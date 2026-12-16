# Social Tracker

Personal globe of people you meet while traveling. Synced across devices via Firebase project **`social-worldwide`**. Hosted on GitHub Pages.

Live (after Pages is enabled): `https://damiad.github.io/social-tracker/`

Firebase web config is **never committed**. Local uses `.env.local`; Pages builds inject secrets from GitHub Actions.

## Setup checklist

### 1. Firebase (`social-worldwide`)

In [Firebase Console](https://console.firebase.google.com/project/social-worldwide/overview):

1. **Authentication** → enable **Google**
2. **Authentication → Settings → Authorized domains** → add `localhost` and `damiad.github.io`
3. **Firestore Database** → Create database if needed (start locked down is fine)
4. **Rules** — this repo’s `firestore.rules` replaces the deny-all stub. Either:
   - **Fast:** Firebase Console → Firestore → Rules → paste contents of `firestore.rules` → Publish  
   - **CI:** add secret `FIREBASE_SERVICE_ACCOUNT` (JSON key for a service account on `social-worldwide` with Firebase Rules Admin) — workflow `Deploy Firestore rules` publishes on push  
   - **Local:** `FIREBASE_SERVICE_ACCOUNT='$(cat key.json)' npm run deploy:rules`

### 2. GitHub Actions secrets

Repo → **Settings → Secrets and variables → Actions** → add:

| Secret | Value |
| --- | --- |
| `FIREBASE_API_KEY` | from web config `apiKey` |
| `FIREBASE_AUTH_DOMAIN` | `social-worldwide.firebaseapp.com` |
| `FIREBASE_PROJECT_ID` | `social-worldwide` |
| `FIREBASE_STORAGE_BUCKET` | `social-worldwide.firebasestorage.app` |
| `FIREBASE_MESSAGING_SENDER_ID` | from web config |
| `FIREBASE_APP_ID` | from web config |
| `FIREBASE_MEASUREMENT_ID` | from web config (optional) |

### 3. GitHub Pages

**Settings → Pages → Source → GitHub Actions**, then re-run the deploy workflow.

## Local

```bash
cp .env.example .env.local
# fill VITE_FIREBASE_* in .env.local (gitignored)
npm install
npm run dev
```
