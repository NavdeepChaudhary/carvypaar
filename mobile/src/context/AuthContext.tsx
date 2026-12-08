import { useAuth as useClerkAuth } from "@clerk/expo";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";

import {
  ApiError,
  apiFetch,
  getStoredRefreshToken,
  onSessionChange,
  refreshSession,
  retryWhileWaking,
  storeSession,
} from "@/lib/api";
import { CLERK_ENABLED } from "@/lib/config";
import type { AuthResponse, ProfileUpdate, User } from "@/lib/types";

/**
 * Sign-in is done by Clerk. Once Clerk says someone is signed in, we trade their Clerk session
 * token for a CarVypaar session (POST /api/auth/clerk), exactly like the website. The CarVypaar
 * refresh token is kept in secure storage, so reopening the app restores the session without
 * another exchange.
 */
interface AuthContextValue {
  user: User | null;
  /** True until we know whether someone is signed in. */
  loading: boolean;
  /** The last sign-in error, if the exchange with the API failed. */
  error: string | null;
  logout: () => Promise<void>;
  updateProfile: (data: ProfileUpdate) => Promise<User>;
  /** Retry the exchange after an error. */
  retry: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

type ApplySession = (session: AuthResponse | null) => void;

/** Keeps the CarVypaar session in step with Clerk's. Rendered only when Clerk is configured. */
function ClerkSessionSync({
  applySession,
  hasSession,
  onSettled,
  onError,
  signOutRef,
  retryKey,
}: {
  applySession: ApplySession;
  hasSession: () => boolean;
  onSettled: () => void;
  onError: (message: string | null) => void;
  signOutRef: { current: (() => Promise<void>) | null };
  retryKey: number;
}) {
  const { isLoaded, isSignedIn, userId, getToken, signOut } = useClerkAuth();
  signOutRef.current = () => signOut();

  useEffect(() => {
    if (!isLoaded) return;
    let cancelled = false;
    (async () => {
      if (isSignedIn) {
        onError(null);
        // A stored CarVypaar session for this device? Restoring it skips the exchange.
        if (!hasSession() && (await getStoredRefreshToken())) {
          const restored = await refreshSession();
          if (cancelled) return;
          if (restored) {
            applySession(restored);
            onSettled();
            return;
          }
        }
        if (hasSession()) {
          onSettled();
          return;
        }
        try {
          const session = await retryWhileWaking(async (attempt) => {
            // A fresh Clerk token each time: they only live about a minute.
            const token = await getToken({ skipCache: attempt > 0 });
            if (!token) throw new ApiError("Couldn't read your sign-in session", 401);
            return apiFetch<AuthResponse>("/api/auth/clerk", { method: "POST", body: { token }, auth: false, wake: false });
          }, () => cancelled);
          if (cancelled) return;
          await storeSession(session);
          applySession(session);
        } catch (err) {
          if (cancelled) return;
          applySession(null);
          onError(
            err instanceof ApiError
              ? err.status >= 502 && err.status <= 504
                ? `The CarVypaar server didn't answer (${err.status}). Please try again in a minute.`
                : err.message
              : "Couldn't sign you in. Please try again.",
          );
        }
      } else if (hasSession() || (await getStoredRefreshToken())) {
        // Signed out of Clerk: end the CarVypaar session too.
        const refresh_token = await getStoredRefreshToken();
        await apiFetch<void>("/api/auth/logout", { method: "POST", body: { refresh_token }, auth: false, wake: false }).catch(
          () => undefined,
        );
        await storeSession(null);
        if (!cancelled) applySession(null);
      }
      if (!cancelled) onSettled();
    })();
    return () => {
      cancelled = true;
    };
    // userId: re-sync when a different person signs in.
  }, [isLoaded, isSignedIn, userId, getToken, applySession, hasSession, onSettled, onError, retryKey]);

  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(CLERK_ENABLED);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  // Absolute expiry time (ms). A new value on every session, so the timer below re-arms.
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const userRef = useRef<User | null>(null);
  const clerkSignOut = useRef<(() => Promise<void>) | null>(null);

  const applySession = useCallback<ApplySession>((session) => {
    userRef.current = session?.user ?? null;
    setUser(session?.user ?? null);
    setExpiresAt(session ? Date.now() + session.expires_in * 1000 : null);
  }, []);
  const hasSession = useCallback(() => userRef.current !== null, []);
  const settle = useCallback(() => setLoading(false), []);

  // Refresh a minute before the access token expires, and when the app comes back to the
  // foreground after the timer may have been paused.
  useEffect(() => {
    if (!expiresAt) return;
    const delay = Math.max(10_000, expiresAt - Date.now() - 60_000);
    const timer = setTimeout(() => void refreshSession(), delay);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && Date.now() > expiresAt - 60_000) void refreshSession();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [expiresAt]);

  // A background refresh that failed for good (token revoked) signs the user out here too.
  useEffect(
    () =>
      onSessionChange((session) => {
        if (session) applySession(session);
      }),
    [applySession],
  );

  const logout = useCallback(async () => {
    const refresh_token = await getStoredRefreshToken();
    try {
      await apiFetch<void>("/api/auth/logout", { method: "POST", body: { refresh_token }, auth: false, wake: false });
    } catch {
      // Signing out locally matters more than telling the server.
    } finally {
      await storeSession(null);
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

  const retry = useCallback(() => setRetryKey((k) => k + 1), []);

  const value = useMemo(
    () => ({ user, loading, error, logout, updateProfile, retry }),
    [user, loading, error, logout, updateProfile, retry],
  );

  return (
    <AuthContext.Provider value={value}>
      {CLERK_ENABLED && (
        <ClerkSessionSync
          applySession={applySession}
          hasSession={hasSession}
          onSettled={settle}
          onError={setError}
          signOutRef={clerkSignOut}
          retryKey={retryKey}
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
