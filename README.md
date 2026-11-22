# PG Saathi 🏠

**"PG lene se pehle, rehne walon ka sach padhiye."**

PG Saathi is a community-driven review platform for PG (paying guest) accommodations across India — built for students, job seekers and everyone living away from home.

Most PG listings only show you the room and the food. PG Saathi shows you what actually matters: **does the owner return the deposit on time? Is the area safe at night? How does the owner behave when there's a problem?** Real answers, from people who actually lived there.

## Why this exists

Thousands of students and job seekers move to new cities every year. Many end up in PGs where deposits are withheld, hidden charges appear, and complaints are met with hostility. These experiences don't just cost money — they take a real toll on mental health, especially for people living alone far from family.

PG Saathi turns individual bad experiences into collective knowledge, so the next person doesn't have to learn the hard way.

## Features

- 🔍 **Search & filter** — by city, state, PG type (boys / girls / co-ed), budget
- ⭐ **5-dimension ratings** — Safety, **Deposit Return**, Food, Cleanliness, Owner Behavior
- 🚩 **Red flags** — residents can flag specific issues: "deposit not returned", "hidden charges", "owner misbehavior", "area unsafe" and more, with counts shown per PG
- 🕵️ **Anonymous reviews** — reviews appear as "Resident", so people can be honest without fear
- ✏️ **One review per person per PG** — editable anytime, keeps ratings fair
- 📊 **Live stats** — PGs listed, reviews, cities covered, deposit red-flags
- 📱 **Installable PWA** — installs like a native app with its own icon
- 💜 **Mental health support** — India's free 24x7 government helplines (Tele-MANAS 14416, KIRAN 1800-599-0019) built into the app
- 📖 **Safety guides** — practical checks to do before taking any PG

## Tech stack

- **Frontend:** Vanilla HTML/CSS/JS — zero frameworks, fast and lightweight
- **Backend:** Node.js (zero dependencies) — static server + JSON API
- **Storage:** File-based JSON (PostgreSQL migration in progress)
- **PWA:** Web manifest + service worker, installable on desktop and Android

## Run locally

Requires Node.js 18+. No `npm install` needed.

```bash
npm start
```

Then open: http://localhost:3000

The server also prints a LAN address so you can open it on your phone over the same WiFi. Data is stored in `data/db.json` (auto-created).

## API

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/data` | GET | All PGs and reviews |
| `/api/pgs` | POST | Add a PG |
| `/api/reviews` | POST | Add or update a review (upsert per user per PG) |

## Roadmap

- [x] Core app: PGs, ratings, red flags, reviews
- [x] PWA install support
- [ ] PostgreSQL database (Supabase)
- [ ] Cloud hosting with HTTPS
- [ ] Review reporting & moderation
- [ ] Privacy policy
- [ ] **Google Play Store release** (via Trusted Web Activity)
- [ ] Phone OTP login & verified-resident badges
- [ ] PG photos

## Contact

📞 +91 82184 81386

---

*Rehne walon ka sach, aane walon ki taakat.* 💜
