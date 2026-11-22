# PG Saathi

Sach bolne wale PG reviews — har city, har state. Students, job seekers aur ghar se door
rehne walon ke liye: deposit wapsi, safety, khaana, safai aur owner behavior par ratings,
plus red flags ("deposit wapas nahi mila", "hidden charges", etc.).

## Chalane ka tareeka

```bash
npm start
```

Phir browser mein kholen: http://localhost:3000

Server start hote hi phone ka address bhi print karta hai (same WiFi par):
`http://<aapka-ip>:3000`

## Kya chahiye

Sirf Node.js (v18+). Koi npm install nahi — zero dependencies.

## Data kahan save hota hai

`data/db.json` mein (server khud banata hai). Backup lena ho to yahi file copy karein.

## Structure

- `server.js` — HTTP server: static files + JSON API (`/api/data`, `/api/pgs`, `/api/reviews`)
- `public/index.html` — poora app (UI + logic)
- `public/manifest.webmanifest`, `public/sw.js`, `public/icon.svg` — PWA (phone par
  "Add to Home Screen" se install hota hai)

## Internet par daalna ho to

Ye app kisi bhi Node hosting par waise hi chal jayega (Render, Railway, ek VPS, etc.) —
`PORT` environment variable respect karta hai. Dhyaan rahe: `data/db.json` file-based hai,
isliye serious traffic ke liye aage chal kar ek asli database (PostgreSQL/SQLite) lagana sahi rahega.
