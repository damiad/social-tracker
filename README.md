# Social Tracker

Personal globe of people you meet while traveling. Synced across devices via the **same Firebase project as net-worth-tracker**. Hosted on GitHub Pages.

Live (after merge): `https://damiad.github.io/social-tracker/`

## Setup on your side (two one-time clicks)

No new Google Cloud project. No Cursor hosting. No GitHub secrets.

1. **GitHub Pages:** repo Settings → Pages → Source → **GitHub Actions**
2. **Firebase auth domain:** [Firebase Console](https://console.firebase.google.com/) → project **net-worth-tracker-1716b** → Authentication → Settings → Authorized domains → Add `damiad.github.io`

Then re-run the failed **Deploy to GitHub Pages** workflow (Actions tab → Run workflow), or push any commit to `main`. Google sign-in works on Pages; Firestore already allows `artifacts/social-tracker/users/{yourUid}/…`.

## Local

```bash
npm install
npm run dev
```

Sign in with Google, or continue device-only (localStorage) and sync later.

## Deploy

Push/merge to `main` → GitHub Actions publishes to Pages. No secrets required.
