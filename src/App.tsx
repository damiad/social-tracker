import {
  getRedirectResult,
  onAuthStateChanged,
  signOut,
  type User,
} from "firebase/auth";
import { useEffect, useState } from "react";
import { AuthScreen } from "./components/AuthScreen";
import { SocialApp } from "./components/SocialApp";
import { auth, firebaseConfigured } from "./firebase";
import { flushPending, syncLocalIntoCloud } from "./lib/contactsStore";
import { isBrowserOnline } from "./lib/offlineSync";

const LOCAL_ONLY_KEY = "social-tracker-local-only";

function readLocalOnly(): boolean {
  try {
    return localStorage.getItem(LOCAL_ONLY_KEY) === "1";
  } catch {
    return false;
  }
}

function writeLocalOnly(on: boolean) {
  try {
    if (on) localStorage.setItem(LOCAL_ONLY_KEY, "1");
    else localStorage.removeItem(LOCAL_ONLY_KEY);
  } catch {
    /* ignore */
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!firebaseConfigured);
  const [localOnly, setLocalOnly] = useState(
    () => !firebaseConfigured || readLocalOnly(),
  );
  const [error, setError] = useState<string | null>(null);
  const [syncNote, setSyncNote] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseConfigured || !auth) {
      setReady(true);
      return;
    }

    const current = auth;
    let cancelled = false;

    void (async () => {
      try {
        const result = await getRedirectResult(current);
        if (cancelled) return;
        if (result?.user) {
          setUser(result.user);
          setLocalOnly(false);
        } else if (sessionStorage.getItem("social-tracker-auth-redirect")) {
          // Came back from redirect without a session (common on GitHub Pages).
          setError(
            "Google redirect did not complete on this host. Allow popups and use Sign in with Google again (popup flow).",
          );
        }
      } catch (err) {
        console.error(err);
        if (cancelled) return;
        const code =
          err && typeof err === "object" && "code" in err
            ? String((err as { code: unknown }).code)
            : "unknown";
        const message =
          err && typeof err === "object" && "message" in err
            ? String((err as { message: unknown }).message)
            : "Redirect sign-in failed";
        setError(`Google sign-in failed (${code}): ${message}`);
      } finally {
        sessionStorage.removeItem("social-tracker-auth-redirect");
      }
    })();

    const unsub = onAuthStateChanged(current, (next) => {
      if (cancelled) return;
      setUser(next);
      setReady(true);
      if (next) {
        writeLocalOnly(false);
        setLocalOnly(false);
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;

    async function syncNow() {
      if (!isBrowserOnline()) {
        setSyncNote("Offline — changes stay on this device and sync when you reconnect");
        return;
      }
      try {
        await syncLocalIntoCloud(uid);
        await flushPending(uid);
        setSyncNote("Synced with your Google account");
      } catch (err) {
        console.error(err);
        setSyncNote("Signed in, but cloud sync failed — check Firestore rules");
      }
    }

    void syncNow();
    window.addEventListener("online", syncNow);
    window.addEventListener("offline", syncNow);
    return () => {
      window.removeEventListener("online", syncNow);
      window.removeEventListener("offline", syncNow);
    };
  }, [user]);

  if (!ready) {
    return (
      <div className="app-shell flex min-h-screen items-center justify-center text-[#9bb8b2]">
        Loading…
      </div>
    );
  }

  if (!user && !localOnly) {
    return (
      <AuthScreen
        error={error}
        setError={setError}
        onContinueLocal={() => {
          writeLocalOnly(true);
          setLocalOnly(true);
        }}
      />
    );
  }

  return (
    <SocialApp
      uid={user?.uid ?? null}
      me={{
        name: user?.displayName || "This device",
        email: user?.email || "Local only — sign in to sync",
        synced: Boolean(user),
      }}
      syncNote={syncNote}
      onSignIn={() => {
        writeLocalOnly(false);
        setLocalOnly(false);
      }}
      onSignOut={
        user && auth
          ? () => {
              const current = auth;
              if (current) void signOut(current);
            }
          : () => {
              setLocalOnly(false);
            }
      }
    />
  );
}
