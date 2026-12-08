"use client";

import { useAuth as useClerkAuth } from "@clerk/nextjs";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { ApiError, apiFetch, onSessionChange, refreshSession, setAccessToken } from "@/lib/api";
import { disablePush } from "@/lib/push";
import { CLERK_ENABLED } from "@/lib/clerk";
import type { AuthResponse, ProfileUpdate, User } from "@/lib/types";

/**
 * Sign-in is done by Clerk. Once Clerk says someone is signed in, we trade their Clerk
 * session token for a CarVypaar session (POST /api/auth/clerk), which the rest of the app
 * uses exactly as before: access token in memory, refresh token in an httpOnly cookie.
 */
interface AuthContextValue {
  user: User | null;
  /** True until we know whether someone is signed in. */
  loading: boolean;
  /** True while a Clerk sign-in is being turned into a CarVypaar session (can take a while if the server is waking). */
  signingIn: boolean;
  logout: () => Promise<void>;
  updateProfile: (data: ProfileUpdate) => Promise<User>;
  becomeSeller: () => Promise<User>;
  reloadUser: () => Promise<User>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

type ApplySession = (session: AuthResponse | null) => void;

/** How long sign-in keeps retrying while the API server wakes from sleep. */
const WAKE_TIMEOUT_MS = 90_000;
/** If Clerk hasn't loaded by then (slow network, blocked script), stop waiting and show "Sign in". */
const CLERK_LOAD_TIMEOUT_MS = 8_000;

/** Errors a sleeping or still-booting server gives: unreachable, or a gateway error. */
function isWakingUp(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504);
}

/** Keeps the CarVypaar session in step with Clerk's. Rendered only when Clerk is configured. */
function ClerkSessionSync({
  applySession,
  hasSession,
  onSettled,
  onClerkLoaded,
  onSigningIn,
  signOutRef,
}: {
  applySession: ApplySession;
  hasSession: () => boolean;
  onSettled: () => void;
  onClerkLoaded: () => void;
  onSigningIn: (busy: boolean) => void;
  signOutRef: { current: (() => Promise<void>) | null };
}) {
  const { isLoaded, isSignedIn, userId, getToken, signOut } = useClerkAuth();
  signOutRef.current = () => signOut();
  // The Clerk user we already hold a CarVypaar session for, so re-renders don't repeat the exchange.
  const exchangedFor = useRef<string | null>(null);

  useEffect(() => {
    if (isLoaded) onClerkLoaded();
  }, [isLoaded, onClerkLoaded]);

  useEffect(() => {
    if (!isLoaded) return;
    let cancelled = false;
    (async () => {
      if (isSignedIn && hasSession() && exchangedFor.current === userId) {
        onSettled(); // already signed in to CarVypaar as this person
        return;
      }
      if (isSignedIn) {
        // The free API server sleeps when idle; while it boots (up to about a minute) its
        // host answers 502/503/504 or drops the connection. Keep trying through that.
        const deadline = Date.now() + WAKE_TIMEOUT_MS;
        let wakingToast: string | number | undefined;
        onSigningIn(true);
        try {
          for (let attempt = 0; ; attempt++) {
            try {
              // A fresh Clerk token each time: they only live about a minute.
              const token = await getToken({ skipCache: attempt > 0 });
              if (!token) throw new ApiError("Couldn't read your sign-in session", 401);
              const session = await apiFetch<AuthResponse>("/api/auth/clerk", { method: "POST", body: { token }, auth: false });
              if (!cancelled) {
                exchangedFor.current = userId ?? null;
                applySession(session);
              }
              break;
            } catch (err) {
              if (cancelled) return;
              if (!isWakingUp(err) || Date.now() > deadline) throw err;
              wakingToast ??= toast.loading("Waking up the server… this can take up to a minute.");
              await new Promise((r) => setTimeout(r, Math.min(2_000 * 2 ** attempt, 8_000)));
              if (cancelled) return;
            }
          }
        } catch (err) {
          if (cancelled) return;
          applySession(null);
          toast.error(err instanceof ApiError ? err.message : "Couldn't sign you in. Please try again.");
        } finally {
          if (wakingToast !== undefined) toast.dismiss(wakingToast);
          if (!cancelled) onSigningIn(false);
        }
      } else if (hasSession()) {
        // Signed out of Clerk (here or in another tab): end the CarVypaar session too.
        exchangedFor.current = null;
        await apiFetch<void>("/api/auth/logout", { method: "POST", auth: false }).catch(() => undefined);
        if (!cancelled) applySession(null);
      }
      if (!cancelled) onSettled();
    })();
    return () => {
      cancelled = true;
      onSigningIn(false);
    };
    // userId: re-sync when a different person signs in.
  }, [isLoaded, isSignedIn, userId, getToken, applySession, hasSession, onSettled, onSigningIn]);

  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  // Absolute expiry time (ms). A new value on every session, so the timer below re-arms.
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const userRef = useRef<User | null>(null);
  const clerkSignOut = useRef<(() => Promise<void>) | null>(null);

  const applySession = useCallback<ApplySession>((session) => {
    setAccessToken(session?.access_token ?? null);
    userRef.current = session?.user ?? null;
    setUser(session?.user ?? null);
    setExpiresAt(session ? Date.now() + session.expires_in * 1000 : null);
  }, []);
  const hasSession = useCallback(() => userRef.current !== null, []);
  const settle = useCallback(() => setLoading(false), []);
  const [signingIn, setSigningIn] = useState(false);
  const clerkLoaded = useRef(false);
  const markClerkLoaded = useCallback(() => {
    clerkLoaded.current = true;
  }, []);

  // Never leave the navbar on a blank placeholder: if Clerk is slow or blocked, show "Sign in".
  useEffect(() => {
    if (!CLERK_ENABLED) return;
    const timer = window.setTimeout(() => {
      if (!clerkLoaded.current) setLoading(false);
    }, CLERK_LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  // Refresh a minute before the access token expires, so public pages (which
  // don't retry on 401) keep seeing the user as signed in.
  useEffect(() => {
    if (!expiresAt) return;
    const delay = Math.max(10_000, expiresAt - Date.now() - 60_000);
    const timer = window.setTimeout(() => void refreshSession(), delay);
    return () => window.clearTimeout(timer);
  }, [expiresAt]);

  useEffect(() => onSessionChange(applySession), [applySession]);

  // Without Clerk (GitHub Pages preview) nobody can sign in: we're done loading at once.
  useEffect(() => {
    if (!CLERK_ENABLED) setLoading(false);
  }, []);

  const logout = useCallback(async () => {
    // This browser stops getting the account's phone notifications (best effort, never blocks sign-out).
    await disablePush().catch(() => undefined);
    try {
      await apiFetch<void>("/api/auth/logout", { method: "POST", auth: false });
    } catch {
      // Signing out locally matters more than telling the server.
    } finally {
      applySession(null);
    }
    await clerkSignOut.current?.();
  }, [applySession]);

  const updateProfile = useCallback(async (data: ProfileUpdate) => {
    const updated = await apiFetch<User>("/api/users/me", { method: "PATCH", body: data });
    userRef.current = updated;
    setUser(updated);
    return updated;
  }, []);

  const becomeSeller = useCallback(async () => {
    const updated = await apiFetch<User>("/api/users/me/become-seller", { method: "POST" });
    userRef.current = updated;
    setUser(updated);
    return updated;
  }, []);

  /** Re-read my account (e.g. after joining a dealership turned a buyer into a seller). */
  const reloadUser = useCallback(async () => {
    const updated = await apiFetch<User>("/api/users/me");
    userRef.current = updated;
    setUser(updated);
    return updated;
  }, []);

  const value = useMemo(
    () => ({ user, loading, signingIn, logout, updateProfile, becomeSeller, reloadUser }),
    [user, loading, signingIn, logout, updateProfile, becomeSeller, reloadUser],
  );

  return (
    <AuthContext.Provider value={value}>
      {CLERK_ENABLED && (
        <ClerkSessionSync
          applySession={applySession}
          hasSession={hasSession}
          onSettled={settle}
          onClerkLoaded={markClerkLoaded}
          onSigningIn={setSigningIn}
          signOutRef={clerkSignOut}
        />
      )}
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
