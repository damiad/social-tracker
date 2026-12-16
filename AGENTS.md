# AGENTS.md

Guidance for AI agents (and humans) working in the **Social Tracker** repository.
Read this before making changes.

## What this project is

A personal travel social notebook. The owner saves people they meet (name, city, rating, notes, Instagram / WhatsApp / Telegram links), sees them on a 3D globe, and filters by country, city, or distance from where they are.

- **Frontend:** React 19 + TypeScript + Vite
- **Styling:** Tailwind CSS v4 (via `@tailwindcss/vite`)
- **Globe:** `react-globe.gl`
- **Auth + sync:** Firebase Auth (Google) + Firestore on the **social-worldwide** Firebase project
- **Hosting:** GitHub Pages (`.github/workflows/pages.yml` on every push to `main`)
- **Offline / backup:** `localStorage` cache + JSON export/import

## Repository layout

```
src/
  main.tsx                 # React entry
  App.tsx                  # Auth gate + sync-on-sign-in
  index.css                # Tailwind + theme
  firebase.ts              # Firebase init (project social-worldwide)
  firebaseConfig.ts        # Public web client config for social-worldwide
  components/
    AuthScreen.tsx         # Google sign-in / device-only
    SocialApp.tsx          # Globe, filters, people list, add/edit form
    GlobeView.tsx          # 3D globe markers
  lib/
    contactsStore.ts       # Firestore + localStorage CRUD, backup import/export
    geocode.ts             # Open-Meteo city search (browser)
    geo.ts                 # haversine, flags, link helpers
    samplePeople.ts        # Demo contacts
    types.ts               # Contact / GeoResult types
firestore.rules            # Owner-only rules for artifacts/social-tracker/users/{uid}/**
.github/workflows/pages.yml
```

## Build / run

```bash
npm install
npm run dev          # Vite on localhost
npm run build        # tsc --noEmit && vite build — must pass before every commit
```

## Domain conventions

- **Use Firebase project `social-worldwide`** (not net-worth). Data path: `artifacts/social-tracker/users/{uid}/contacts/{id}`.
- **Authorized domain:** for Pages, `damiad.github.io` must be listed under Firebase Authentication → Authorized domains (one-time).
- Firebase web config is loaded from env (`VITE_FIREBASE_*`). Never commit `.env.local` or real keys. Pages CI reads `FIREBASE_*` repo secrets.
- Keep `firestore.rules` owner-only for `artifacts/social-tracker/users/{uid}/**`. Source of truth is the repo file. CI deploys it only when `FIREBASE_SERVICE_ACCOUNT` is set (Actions secret); otherwise paste/publish from Console. The agent cannot push rules without that secret.
- **Privacy:** each signed-in user only reads/writes their own contacts. Never weaken Firestore access in client code.
- **Device-only mode** is allowed; on Google sign-in, merge local contacts into the cloud account.
- **Sample people** must stay labelled `sample` and be clearable.
- **City picks** go through Open-Meteo geocode so lat/lon exist for distance filters. Do not store city names without coordinates.
- Keep English UI copy. Keep the existing teal/amber/ink visual language unless redesigning on purpose.
- Do **not** switch to Cursor `publish-app` hosting unless the owner asks (they prefer GitHub Pages).

## Git & deployment workflow

- **Always merge to `main` when the change is done, without waiting for confirmation.** Work on a feature branch named `cursor/<descriptive-name>-61cc`, open a PR for the record, and merge it into `main` in the same run. Do not leave PRs open for approval or a "say the word" step.
- Merge with `git merge --no-ff` into `main`, then `git push origin main`. This keeps the merge commit visible in history.
- After merging, delete the feature branch on the remote and locally (`git push origin --delete <branch>`, `git branch -d <branch>`).
- One logical change per commit, with a descriptive message.
- Run `npm run build` before committing. Do not commit `node_modules`, `dist`, or `*.tsbuildinfo`.
- **GitHub Pages:** `.github/workflows/pages.yml` builds `dist/` and deploys it on every push to `main`. The Vite `base` is `/social-tracker/` only when `GITHUB_ACTIONS` is set, so local dev keeps serving from `/`.
- **One-time repo setup:** GitHub → Settings → Pages → Source **GitHub Actions** (the Actions token cannot create the Pages site by itself). Same as travel-tracker after first enable.
- After a merge, watch the Pages workflow and confirm the site responds (expect HTTP 200 at `https://damiad.github.io/social-tracker/`).

## Conventions for changes

- Keep data-processing helpers in `src/lib/` so they stay easy to test without React.
- Prefer small, focused commits over large mixed ones.
- Do not add a second backend, auth provider, or database without the owner asking.
