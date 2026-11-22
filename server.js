"use strict";
/* PG Saathi — Node server (static files + JSON API)
   Storage: PostgreSQL (DATABASE_URL set) ya local JSON file (development) */
const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");

/* .env load (no dependency) */
try {
  for (const line of fs.readFileSync(path.join(__dirname, ".env"), "utf8").split("\n")) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch (_) {}

const store = process.env.DATABASE_URL ? require("./store-pg") : require("./store-file");
const STORE_KIND = process.env.DATABASE_URL ? "PostgreSQL (Supabase)" : "local file (data/db.json)";

const PUBLIC = path.join(__dirname, "public");
const PORT = process.env.PORT || 3000;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml"
};

const clean = (v, max) => String(v ?? "").trim().slice(0, max);
const num = (v, max) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n) : 0;
};

function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let s = "";
    req.on("data", c => {
      s += c;
      if (s.length > 200000) { reject(new Error("too large")); req.destroy(); }
    });
    req.on("end", () => {
      try { resolve(JSON.parse(s || "{}")); } catch (e) { reject(e); }
    });
    req.on("error", reject);
  });
}

const GENDERS = ["boys", "girls", "coed"];
const DIM_KEYS = ["safety", "deposit", "food", "clean", "owner"];
const FLAG_KEYS = ["deposit", "hidden", "behave", "unsafe", "water", "food", "privacy", "rules"];

function validatePg(b) {
  const pg = {
    name: clean(b.name, 80),
    state: clean(b.state, 40),
    city: clean(b.city, 40),
    area: clean(b.area, 60),
    gender: GENDERS.includes(b.gender) ? b.gender : "",
    rent: num(b.rent, 200000),
    deposit: num(b.deposit, 500000),
    notes: clean(b.notes, 300),
    createdBy: clean(b.createdBy, 40),
    createdAt: Date.now()
  };
  if (!pg.name || !pg.state || !pg.city || !pg.gender) return null;
  return pg;
}

function validateReview(b) {
  const pgId = clean(b.pgId, 40);
  if (!pgId) return null;
  const ratings = {};
  for (const k of DIM_KEYS) {
    const v = Number(b.ratings && b.ratings[k]);
    if (!(v >= 1 && v <= 5)) return null;
    ratings[k] = Math.round(v);
  }
  const text = clean(b.text, 1200);
  if (text.length < 20) return null;
  const flags = Array.isArray(b.flags) ? b.flags.filter(f => FLAG_KEYS.includes(f)) : [];
  return {
    pgId,
    uid: clean(b.uid, 40),
    ratings, flags, text,
    stay: clean(b.stay, 10),
    createdAt: Date.now()
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;

  try {
    /* ---- API ---- */
    if (p === "/api/data" && req.method === "GET") {
      return sendJSON(res, 200, await store.getData());
    }
    if (p === "/api/pgs" && req.method === "POST") {
      let body;
      try { body = await readBody(req); } catch (_) { return sendJSON(res, 400, { error: "Invalid request" }); }
      const pg = validatePg(body);
      if (!pg) return sendJSON(res, 400, { error: "Naam, state, city aur type zaroori hai." });
      const id = await store.addPg(pg);
      return sendJSON(res, 200, { id });
    }
    if (p === "/api/reviews" && req.method === "POST") {
      let body;
      try { body = await readBody(req); } catch (_) { return sendJSON(res, 400, { error: "Invalid request" }); }
      const rev = validateReview(body);
      if (!rev || !(await store.hasPg(rev.pgId))) {
        return sendJSON(res, 400, { error: "Review poora bharein: har rating + kam se kam 20 characters." });
      }
      const id = await store.upsertReview(rev);
      return sendJSON(res, 200, { id });
    }
    if (p === "/api/reports" && req.method === "POST") {
      let body;
      try { body = await readBody(req); } catch (_) { return sendJSON(res, 400, { error: "Invalid request" }); }
      const REASONS = ["fake", "abuse", "spam", "wrong", "other"];
      const reviewId = clean(body.reviewId, 40);
      const reason = REASONS.includes(body.reason) ? body.reason : "other";
      if (!reviewId) return sendJSON(res, 400, { error: "Invalid request" });
      const result = await store.addReport(reviewId, clean(body.uid, 40), reason);
      if (!result.ok) return sendJSON(res, 400, { error: "Ye review nahi mila." });
      return sendJSON(res, 200, { ok: true });
    }
    if (p.startsWith("/api/")) return sendJSON(res, 404, { error: "Not found" });
  } catch (err) {
    console.error("API error:", err.message);
    return sendJSON(res, 500, { error: "Server mein dikkat aa gayi — thodi der baad try karein." });
  }

  /* ---- static ---- */
  let file = p === "/" ? "/index.html" : p === "/privacy" ? "/privacy.html" : p;
  file = path.normalize(file).replace(/^(\.\.[/\\])+/, "");
  const full = path.join(PUBLIC, file);
  if (!full.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.readFile(full, (err, buf) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    res.end(buf);
  });
});

server.on("error", err => {
  if (err.code === "EADDRINUSE") {
    console.error("Port " + PORT + " par pehle se koi server chal raha hai.");
    console.error("Ya to use band karein, ya dusre port par chalayein:  PORT=3001 npm start");
    process.exit(1);
  }
  throw err;
});

store.init().then(() => {
  server.listen(PORT, () => {
    const nets = os.networkInterfaces();
    let lan = null;
    for (const list of Object.values(nets)) {
      for (const n of list || []) {
        if (n.family === "IPv4" && !n.internal) { lan = n.address; break; }
      }
      if (lan) break;
    }
    console.log("PG Saathi chal raha hai (storage: " + STORE_KIND + "):");
    console.log("  Computer par : http://localhost:" + PORT);
    if (lan) console.log("  Phone par (same WiFi): http://" + lan + ":" + PORT);
  });
}).catch(err => {
  console.error("Database se connect nahi ho paya:", err.message);
  process.exit(1);
});
