"use strict";
/* PostgreSQL storage (Supabase) */
const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 5
});

const newId = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);

async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS pgs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      state TEXT NOT NULL,
      city TEXT NOT NULL,
      area TEXT DEFAULT '',
      gender TEXT DEFAULT '',
      rent INTEGER DEFAULT 0,
      deposit INTEGER DEFAULT 0,
      notes TEXT DEFAULT '',
      created_by TEXT DEFAULT '',
      created_at BIGINT
    );
    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      pg_id TEXT NOT NULL REFERENCES pgs(id) ON DELETE CASCADE,
      uid TEXT DEFAULT '',
      ratings JSONB NOT NULL,
      flags JSONB NOT NULL DEFAULT '[]',
      text_body TEXT NOT NULL,
      stay TEXT DEFAULT '',
      created_at BIGINT,
      edited_at BIGINT
    );
    CREATE INDEX IF NOT EXISTS reviews_pg_idx ON reviews(pg_id);
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
      uid TEXT DEFAULT '',
      reason TEXT DEFAULT '',
      created_at BIGINT
    );
    ALTER TABLE reviews ADD COLUMN IF NOT EXISTS hidden BOOLEAN DEFAULT FALSE;
  `);
}

function pgRow(r) {
  return {
    name: r.name, state: r.state, city: r.city, area: r.area, gender: r.gender,
    rent: Number(r.rent) || 0, deposit: Number(r.deposit) || 0, notes: r.notes,
    createdBy: r.created_by, createdAt: Number(r.created_at) || 0
  };
}
function revRow(r) {
  const out = {
    pgId: r.pg_id, uid: r.uid, ratings: r.ratings, flags: r.flags,
    text: r.text_body, stay: r.stay, createdAt: Number(r.created_at) || 0
  };
  if (r.edited_at) out.editedAt = Number(r.edited_at);
  return out;
}

async function getData() {
  const [p, r] = await Promise.all([
    pool.query("SELECT * FROM pgs"),
    pool.query("SELECT * FROM reviews WHERE NOT hidden")
  ]);
  const pgs = {}, reviews = {};
  for (const row of p.rows) pgs[row.id] = pgRow(row);
  for (const row of r.rows) reviews[row.id] = revRow(row);
  return { pgs, reviews };
}

async function hasPg(id) {
  const res = await pool.query("SELECT 1 FROM pgs WHERE id=$1", [id]);
  return res.rowCount > 0;
}

async function addPg(pg) {
  const id = newId();
  await pool.query(
    `INSERT INTO pgs (id,name,state,city,area,gender,rent,deposit,notes,created_by,created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [id, pg.name, pg.state, pg.city, pg.area, pg.gender, pg.rent, pg.deposit, pg.notes, pg.createdBy, pg.createdAt]
  );
  return id;
}

async function upsertReview(rev) {
  // one review per user per PG
  let existing = null;
  if (rev.uid) {
    const res = await pool.query("SELECT id, created_at FROM reviews WHERE pg_id=$1 AND uid=$2 LIMIT 1", [rev.pgId, rev.uid]);
    if (res.rowCount) existing = res.rows[0];
  }
  if (existing) {
    await pool.query(
      `UPDATE reviews SET ratings=$1, flags=$2, text_body=$3, stay=$4, edited_at=$5 WHERE id=$6`,
      [JSON.stringify(rev.ratings), JSON.stringify(rev.flags), rev.text, rev.stay, Date.now(), existing.id]
    );
    return existing.id;
  }
  const id = newId();
  await pool.query(
    `INSERT INTO reviews (id,pg_id,uid,ratings,flags,text_body,stay,created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [id, rev.pgId, rev.uid, JSON.stringify(rev.ratings), JSON.stringify(rev.flags), rev.text, rev.stay, rev.createdAt]
  );
  return id;
}

const HIDE_AFTER_REPORTS = 5;

async function addReport(reviewId, uid, reason) {
  const rev = await pool.query("SELECT 1 FROM reviews WHERE id=$1", [reviewId]);
  if (!rev.rowCount) return { ok: false, error: "review-not-found" };
  if (uid) {
    const dup = await pool.query("SELECT 1 FROM reports WHERE review_id=$1 AND uid=$2", [reviewId, uid]);
    if (dup.rowCount) return { ok: true, duplicate: true };
  }
  await pool.query(
    "INSERT INTO reports (id, review_id, uid, reason, created_at) VALUES ($1,$2,$3,$4,$5)",
    [newId(), reviewId, uid, reason, Date.now()]
  );
  const count = await pool.query("SELECT COUNT(*)::int AS n FROM reports WHERE review_id=$1", [reviewId]);
  if (count.rows[0].n >= HIDE_AFTER_REPORTS) {
    await pool.query("UPDATE reviews SET hidden=TRUE WHERE id=$1", [reviewId]);
  }
  return { ok: true };
}

module.exports = { init, getData, hasPg, addPg, upsertReview, addReport, _pool: pool };
