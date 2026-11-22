"use strict";
/* File-based storage (local development without DATABASE_URL) */
const fs = require("fs");
const path = require("path");

const DATA_FILE = path.join(__dirname, "data", "db.json");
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

const newId = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);

async function init() {}
async function getData() { return db; }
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

module.exports = { init, getData, hasPg, addPg, upsertReview };
