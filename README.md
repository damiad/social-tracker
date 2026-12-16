# Social Tracker

Personal globe of people you meet while traveling. Synced across devices via Firebase project **`social-worldwide`**. Hosted on GitHub Pages.

Live (after Pages is enabled): `https://damiad.github.io/social-tracker/`

## Setup checklist (Firebase project `social-worldwide`)

Do these once in [Firebase Console → social-worldwide](https://console.firebase.google.com/project/social-worldwide/overview):

1. **Authentication** → Get started → enable **Google** sign-in provider.
2. **Authentication** → Settings → Authorized domains → add:
   - `localhost`
   - `damiad.github.io`
3. **Firestore Database** → Create database (production mode is fine; rules below lock it down).
4. **Project settings** (gear) → Your apps → **Add app → Web** (if none) → copy the `firebaseConfig` object.
5. Paste that config into chat (or into `src/firebaseConfig.ts`) so the agent can wire it.
6. Deploy rules from this repo (after `firebase login`):
   ```bash
   npx firebase-tools deploy --only firestore:rules --project social-worldwide
   ```

## GitHub Pages (one-time)

Repo **Settings → Pages → Source → GitHub Actions**, then re-run the deploy workflow.

## Local

```bash
npm install
npm run dev
```

Without a filled `firebaseConfig.ts`, the app runs in device-only mode (localStorage).
