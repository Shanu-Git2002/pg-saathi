"use strict";
/* PG Saathi — zero-dependency Node server (static files + JSON API + file-backed DB) */
const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, "public");
const DATA_FILE = path.join(ROOT, "data", "db.json");
const PORT = process.env.PORT || 3000;

let db = { pgs: {}, reviews: {} };
try { db = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); } catch (_) {}
if (!db.pgs) db.pgs = {};
if (!db.reviews) db.reviews = {};
fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = DATA_FILE + ".tmp";
    fs.writeFile(tmp, JSON.stringify(db, null, 1), err => {
      if (!err) fs.rename(tmp, DATA_FILE, () => {});
    });
  }, 150);
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

const newId = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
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
  if (!pgId || !db.pgs[pgId]) return null;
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

  /* ---- API ---- */
  if (p === "/api/data" && req.method === "GET") {
    return sendJSON(res, 200, { pgs: db.pgs, reviews: db.reviews });
  }
  if (p === "/api/pgs" && req.method === "POST") {
    try {
      const pg = validatePg(await readBody(req));
      if (!pg) return sendJSON(res, 400, { error: "Naam, state, city aur type zaroori hai." });
      const id = newId();
      db.pgs[id] = pg;
      save();
      return sendJSON(res, 200, { id });
    } catch (_) { return sendJSON(res, 400, { error: "Invalid request" }); }
  }
  if (p === "/api/reviews" && req.method === "POST") {
    try {
      const rev = validateReview(await readBody(req));
      if (!rev) return sendJSON(res, 400, { error: "Review poora bharein: har rating + kam se kam 20 characters." });
      // one review per user per PG: upsert
      let id = null;
      if (rev.uid) {
        for (const [rid, r] of Object.entries(db.reviews)) {
          if (r.pgId === rev.pgId && r.uid && r.uid === rev.uid) { id = rid; break; }
        }
      }
      if (id) {
        rev.createdAt = db.reviews[id].createdAt || rev.createdAt;
        rev.editedAt = Date.now();
        db.reviews[id] = rev;
      } else {
        id = newId();
        db.reviews[id] = rev;
      }
      save();
      return sendJSON(res, 200, { id });
    } catch (_) { return sendJSON(res, 400, { error: "Invalid request" }); }
  }
  if (p.startsWith("/api/")) return sendJSON(res, 404, { error: "Not found" });

  /* ---- static ---- */
  let file = p === "/" ? "/index.html" : p;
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

server.listen(PORT, () => {
  const nets = os.networkInterfaces();
  let lan = null;
  for (const list of Object.values(nets)) {
    for (const n of list || []) {
      if (n.family === "IPv4" && !n.internal) { lan = n.address; break; }
    }
    if (lan) break;
  }
  console.log("PG Saathi chal raha hai:");
  console.log("  Computer par : http://localhost:" + PORT);
  if (lan) console.log("  Phone par (same WiFi): http://" + lan + ":" + PORT);
});
