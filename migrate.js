"use strict";
/* Ek baar chalane wala script: data/db.json → PostgreSQL */
const fs = require("fs");
const path = require("path");

for (const line of fs.readFileSync(path.join(__dirname, ".env"), "utf8").split("\n")) {
  const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}

const store = require("./store-pg");

(async () => {
  await store.init();
  console.log("Tables ready.");
  let db = { pgs: {}, reviews: {} };
  try { db = JSON.parse(fs.readFileSync(path.join(__dirname, "data", "db.json"), "utf8")); } catch (_) {}

  const idMap = {};
  let nPg = 0, nRev = 0;
  for (const [oldId, pg] of Object.entries(db.pgs || {})) {
    const exists = await store._pool.query("SELECT id FROM pgs WHERE name=$1 AND city=$2 AND created_at=$3", [pg.name, pg.city, pg.createdAt || 0]);
    if (exists.rowCount) { idMap[oldId] = exists.rows[0].id; continue; }
    idMap[oldId] = await store.addPg({
      name: pg.name, state: pg.state, city: pg.city, area: pg.area || "",
      gender: pg.gender || "", rent: pg.rent || 0, deposit: pg.deposit || 0,
      notes: pg.notes || "", createdBy: pg.createdBy || "", createdAt: pg.createdAt || Date.now()
    });
    nPg++;
  }
  for (const rev of Object.values(db.reviews || {})) {
    const pgId = idMap[rev.pgId];
    if (!pgId) continue;
    await store.upsertReview({
      pgId, uid: rev.uid || "", ratings: rev.ratings, flags: rev.flags || [],
      text: rev.text, stay: rev.stay || "", createdAt: rev.createdAt || Date.now()
    });
    nRev++;
  }
  console.log(`Migrated: ${nPg} PGs, ${nRev} reviews.`);
  const counts = await store._pool.query("SELECT (SELECT COUNT(*) FROM pgs) AS pgs, (SELECT COUNT(*) FROM reviews) AS reviews");
  console.log("Database mein ab:", counts.rows[0]);
  await store._pool.end();
})().catch(e => { console.error("Migration failed:", e.message); process.exit(1); });
