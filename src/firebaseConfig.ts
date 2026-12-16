/**
 * Firebase web client config for project `social-worldwide`.
 *
 * Values come from env only — never commit real keys.
 * Local: copy `.env.example` → `.env.local`
 * CI/Pages: GitHub Actions secrets (see README)
 */
function required(name: string): string {
  const value = import.meta.env[name] as string | undefined;
  return (value || "").trim();
}

export const firebaseConfig = {
  apiKey: required("VITE_FIREBASE_API_KEY"),
  authDomain: required("VITE_FIREBASE_AUTH_DOMAIN"),
  projectId: required("VITE_FIREBASE_PROJECT_ID"),
  storageBucket: required("VITE_FIREBASE_STORAGE_BUCKET"),
  messagingSenderId: required("VITE_FIREBASE_MESSAGING_SENDER_ID"),
  appId: required("VITE_FIREBASE_APP_ID"),
  measurementId: required("VITE_FIREBASE_MEASUREMENT_ID") || undefined,
};

export const firebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.storageBucket &&
    firebaseConfig.messagingSenderId &&
    firebaseConfig.appId,
);
