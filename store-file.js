"use strict";
/* File-based storage (local development without DATABASE_URL) */
const fs = require("fs");
const path = require("path");

const DATA_FILE = path.join(__dirname, "data", "db.json");
let db = { pgs: {}, reviews: {}, reports: {} };
try { db = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); } catch (_) {}
if (!db.pgs) db.pgs = {};
if (!db.reviews) db.reviews = {};
if (!db.reports) db.reports = {};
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

const newId = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);

async function init() {}
async function getData() {
  const reviews = {};
  for (const [id, r] of Object.entries(db.reviews)) if (!r.hidden) reviews[id] = r;
  return { pgs: db.pgs, reviews };
}
async function hasPg(id) { return !!db.pgs[id]; }
async function addPg(pg) {
  const id = newId();
  db.pgs[id] = pg;
  save();
  return id;
}
async function upsertReview(rev) {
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
  return id;
}

async function addReport(reviewId, uid, reason) {
  if (!db.reviews[reviewId]) return { ok: false, error: "review-not-found" };
  const dup = Object.values(db.reports).some(r => r.reviewId === reviewId && r.uid && r.uid === uid);
  if (dup) return { ok: true, duplicate: true };
  db.reports[newId()] = { reviewId, uid, reason, createdAt: Date.now() };
  const n = Object.values(db.reports).filter(r => r.reviewId === reviewId).length;
  if (n >= 5) db.reviews[reviewId].hidden = true;
  save();
  return { ok: true };
}

module.exports = { init, getData, hasPg, addPg, upsertReview, addReport };
