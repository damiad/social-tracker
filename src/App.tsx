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
import { syncLocalIntoCloud } from "./lib/contactsStore";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!firebaseConfigured);
  const [localOnly, setLocalOnly] = useState(!firebaseConfigured);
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
      if (next) setLocalOnly(false);
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      try {
        await syncLocalIntoCloud(user.uid);
        setSyncNote("Synced with your Google account");
      } catch (err) {
        console.error(err);
        setSyncNote("Signed in, but cloud sync failed — check Firestore rules");
      }
    })();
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
        onContinueLocal={() => setLocalOnly(true)}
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
      onSignIn={() => setLocalOnly(false)}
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
