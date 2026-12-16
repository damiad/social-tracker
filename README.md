# Social Tracker

Personal globe of people you meet while traveling. Save a name, city, optional rating/note, and Instagram / WhatsApp / Telegram links. Filter by country, city, or distance from where you are.

## Stack (why this one)

| Piece | Choice | Why |
| --- | --- | --- |
| Hosting | Cursor private app | Free for personal use, no Firebase/GCP project to babysit |
| Auth | Cursor sign-in (Google/Gmail works) | Same privacy as a private app; no custom Google OAuth setup |
| Database | Managed Postgres (`cursor-app.json`) | Survives restarts; friends stay forever |
| Cities | Open-Meteo geocoding (free, no key) | Lat/lon for distance filters without shipping a huge cities dump |
| Map | Interactive 3D globe | Spot people by region at a glance |

Net-worth tracker used Firebase + Google popup auth. That still works, but for a single-owner travel notebook this path is simpler: publish as **private**, sign in once, data lands in Postgres.

## Local

```bash
npm install
npm run dev
```

Local auth is a simulated viewer (`cursor/identity.dev.ts`). Local data lives in `.pglite/` (gitignored).

## Data model

`contacts`: name, city, country, lat/lon, rating 1–5, note, links JSON, owner id.
