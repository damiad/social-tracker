/**
 * Firebase web client config for project `social-worldwide`.
 *
 * These values are public (same ones Firebase embeds in any web app).
 * Fill them from:
 *   https://console.firebase.google.com/project/social-worldwide/settings/general
 * → Your apps → Web app → SDK setup → Config
 *
 * Env vars (VITE_FIREBASE_*) override when set (useful for local experiments).
 */
export const firebaseConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY ||
    "REPLACE_ME_SOCIAL_WORLDWIDE_API_KEY",
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    "social-worldwide.firebaseapp.com",
  projectId:
    import.meta.env.VITE_FIREBASE_PROJECT_ID || "social-worldwide",
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    "social-worldwide.firebasestorage.app",
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    "REPLACE_ME_SENDER_ID",
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID || "REPLACE_ME_APP_ID",
  measurementId:
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || undefined,
};

export const firebaseConfigured =
  Boolean(firebaseConfig.apiKey) &&
  !firebaseConfig.apiKey.startsWith("REPLACE_ME") &&
  Boolean(firebaseConfig.appId) &&
  !String(firebaseConfig.appId).startsWith("REPLACE_ME");
