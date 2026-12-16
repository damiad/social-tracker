# Social Tracker

Personal globe of people you meet while traveling. Synced across devices via the **same Firebase project as net-worth-tracker**. Hosted on GitHub Pages.

Live (after merge): `https://damiad.github.io/social-tracker/`

## Setup on your side (one click)

No new Google Cloud project. No Cursor hosting. No GitHub secrets.

1. Open [Firebase Console](https://console.firebase.google.com/) → project **net-worth-tracker-1716b**
2. **Authentication** → **Settings** → **Authorized domains** → Add `damiad.github.io`

That’s it. Google sign-in then works on Pages; Firestore already allows `artifacts/social-tracker/users/{yourUid}/…` under the existing rules.

## Local

```bash
npm install
npm run dev
```

Sign in with Google, or continue device-only (localStorage) and sync later.

## Deploy

Push/merge to `main` → GitHub Actions publishes to Pages. No secrets required.
