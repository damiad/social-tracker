import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { auth, firebaseConfigured } from "../firebase";

interface AuthScreenProps {
  error: string | null;
  setError: (msg: string | null) => void;
  onContinueLocal: () => void;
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
        "Firebase is not configured yet. Paste the social-worldwide web config into src/firebaseConfig.ts.",
      );
      return;
    }
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (err) {
      console.error(err);
      setError(
        "Google sign-in failed. In project social-worldwide enable Google sign-in and add damiad.github.io under Authorized domains.",
      );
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
