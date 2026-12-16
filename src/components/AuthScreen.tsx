import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
} from "firebase/auth";
import { auth, firebaseConfigured } from "../firebase";

interface AuthScreenProps {
  error: string | null;
  setError: (msg: string | null) => void;
  onContinueLocal: () => void;
}

function formatAuthError(err: unknown): string {
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code: unknown }).code)
      : "";
  const message =
    err && typeof err === "object" && "message" in err
      ? String((err as { message: unknown }).message)
      : err instanceof Error
        ? err.message
        : "Unknown error";

  if (code === "auth/unauthorized-domain") {
    return "This domain is not authorized. In Firebase → Authentication → Settings → Authorized domains, add damiad.github.io.";
  }
  if (code === "auth/operation-not-allowed") {
    return "Google sign-in is not enabled. In Firebase → Authentication → Sign-in method, enable Google.";
  }
  if (code === "auth/popup-blocked") {
    return "Sign-in popup was blocked. Allow popups for damiad.github.io and try again.";
  }
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
    return "Sign-in was cancelled. Try again.";
  }
  if (code === "auth/network-request-failed") {
    return "Network error during sign-in. Check your connection and try again.";
  }
  if (
    code === "auth/permission-denied-on-the-service" ||
    message.includes("API_KEY_SERVICE_BLOCKED") ||
    message.includes("Identity Toolkit")
  ) {
    return "Google Cloud API key blocks Authentication. In Google Cloud → APIs & Services → Credentials, open the Browser key, allow Identity Toolkit API + Token Service API (or Don’t restrict key), then Save.";
  }

  return code
    ? `Google sign-in failed (${code}): ${message}`
    : `Google sign-in failed: ${message}`;
}

export function AuthScreen({
  error,
  setError,
  onContinueLocal,
}: AuthScreenProps) {
  async function handleGoogle() {
    setError(null);
    if (!auth) {
      setError(
        "Firebase is not configured yet. Add FIREBASE_* GitHub secrets (or .env.local) and rebuild.",
      );
      return;
    }
    const provider = new GoogleAuthProvider();
    try {
      // Popup on Pages — redirect loops on GitHub Pages because browsers block
      // the firebaseapp.com third-party storage used by signInWithRedirect.
      await signInWithPopup(auth, provider);
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code: unknown }).code)
          : "";
      if (code === "auth/popup-blocked") {
        try {
          sessionStorage.setItem("social-tracker-auth-redirect", "1");
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr) {
          console.error(redirectErr);
          setError(formatAuthError(redirectErr));
          return;
        }
      }
      console.error(err);
      setError(formatAuthError(err));
    }
  }

  return (
    <div className="app-shell flex min-h-screen items-center justify-center px-5 text-[#e8f2ef]">
      <div className="relative z-10 w-full max-w-lg text-center">
        <h1 className="font-display text-5xl tracking-tight text-[#f4f7f5] sm:text-6xl">
          Social Tracker
        </h1>
        <p className="mt-4 text-base text-[#9bb8b2] sm:text-lg">
          Your people on a globe — synced across devices via the{" "}
          <span className="text-[#d5e8e3]">social-worldwide</span> Firebase
          project.
        </p>
        <ul className="mx-auto mt-8 max-w-md space-y-2 text-left text-sm text-[#8eaaa4]">
          <li>Separate from net-worth tracker for cleaner data ownership</li>
          <li>Name, city, rating, Instagram / WhatsApp / Telegram</li>
          <li>Filter by country, city, or distance when you travel</li>
        </ul>

        <div className="mt-10 flex flex-col items-center gap-3">
          {firebaseConfigured ? (
            <button
              type="button"
              onClick={() => void handleGoogle()}
              className="inline-flex items-center gap-2 rounded-full bg-[#f2c14e] px-6 py-3 text-sm font-semibold text-[#1a1404] transition hover:bg-[#ffd76a]"
            >
              <svg className="h-5 w-5" viewBox="0 0 488 512" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M488 261.8C488 403.3 391.1 504 248 504 110.8 504 0 393.2 0 256S110.8 8 248 8c66.8 0 126 23.4 172.9 61.9l-72.2 64.5C308.1 98.4 280.7 84 248 84c-84.3 0-152.3 67.8-152.3 151.8s68 151.8 152.3 151.8c99.9 0 127.9-81.5 131-123.3H248v-85.3h236.1c2.3 12.7 3.9 26.9 3.9 41.4z"
                />
              </svg>
              Sign in with Google
            </button>
          ) : (
            <p className="max-w-sm text-sm text-amber-200/90">
              Waiting for the social-worldwide web app config. You can still
              use the app on this device for now.
            </p>
          )}
          <button
            type="button"
            onClick={onContinueLocal}
            className="text-sm text-[#8eaaa4] underline-offset-2 hover:text-[#d5e8e3] hover:underline"
          >
            Continue on this device only
          </button>
        </div>

        {error && <p className="mt-4 text-sm text-rose-300">{error}</p>}
      </div>
    </div>
  );
}
