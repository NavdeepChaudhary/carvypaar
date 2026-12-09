"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { ApiError, apiFetch, onSessionChange, refreshSession, setAccessToken } from "@/lib/api";
import { disablePush } from "@/lib/push";
import type { AuthResponse, ProfileUpdate, User } from "@/lib/types";

/**
 * The website signs in with Google: Google Identity Services gives the browser an ID token,
 * which we trade for a CarVypaar session (POST /api/auth/google). The session is the usual
 * one: access token in memory, refresh token in an httpOnly cookie. On page load we restore
 * it from that cookie (POST /api/auth/refresh).
 */
interface AuthContextValue {
  user: User | null;
  /** True until we know whether someone is signed in. */
  loading: boolean;
  /** True while a Google sign-in is being turned into a CarVypaar session (can take a while if the server is waking). */
  signingIn: boolean;
  /** Exchange a Google Identity Services credential (ID token) for a session. */
  loginWithGoogle: (credential: string) => Promise<User>;
  /** Email + password sign-in (captcha token when the server asks for one). */
  loginWithPassword: (email: string, password: string, captchaToken: string | null) => Promise<User>;
  /** Email + password sign-up; signs the new member in. */
  register: (data: { full_name: string; email: string; password: string; confirm_password: string }, captchaToken: string | null) => Promise<User>;
  /** Set a new password with an emailed reset link; signs in. */
  resetPassword: (token: string, password: string, confirmPassword: string) => Promise<User>;
  /** Set a first password (Google-only accounts) or change it (needs the current one). */
  changePassword: (newPassword: string, currentPassword?: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (data: ProfileUpdate) => Promise<User>;
  becomeSeller: () => Promise<User>;
  reloadUser: () => Promise<User>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

type ApplySession = (session: AuthResponse | null) => void;

/** How long sign-in keeps retrying while the API server wakes from sleep. */
const WAKE_TIMEOUT_MS = 90_000;

/** Errors a sleeping or still-booting server gives: unreachable, or a gateway error. */
function isWakingUp(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504);
}

/** Retry `run` while the free API server wakes from sleep (it answers 502/503/504 or drops the
 *  connection for up to about a minute), showing one "waking up" toast meanwhile. */
async function whileWaking<T>(run: () => Promise<T>): Promise<T> {
  const deadline = Date.now() + WAKE_TIMEOUT_MS;
  let wakingToast: string | number | undefined;
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        return await run();
      } catch (err) {
        if (!isWakingUp(err) || Date.now() > deadline) throw err;
        wakingToast ??= toast.loading("Waking up the server… this can take up to a minute.");
        await new Promise((r) => setTimeout(r, Math.min(2_000 * 2 ** attempt, 8_000)));
      }
    }
  } finally {
    if (wakingToast !== undefined) toast.dismiss(wakingToast);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  // Absolute expiry time (ms). A new value on every session, so the timer below re-arms.
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const userRef = useRef<User | null>(null);

  const applySession = useCallback<ApplySession>((session) => {
    setAccessToken(session?.access_token ?? null);
    userRef.current = session?.user ?? null;
    setUser(session?.user ?? null);
    setExpiresAt(session ? Date.now() + session.expires_in * 1000 : null);
  }, []);
  const [signingIn, setSigningIn] = useState(false);

  // Restore the session from the refresh cookie on page load (applies it via onSessionChange).
  useEffect(() => {
    refreshSession().finally(() => setLoading(false));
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

  /** POST to a sign-in endpoint (retrying while the server wakes) and open the session it returns. */
  const signInVia = useCallback(async (path: string, body: unknown) => {
    setSigningIn(true);
    try {
      const session = await whileWaking(() => apiFetch<AuthResponse>(path, { method: "POST", body, auth: false }));
      applySession(session);
      return session.user;
    } finally {
      setSigningIn(false);
    }
  }, [applySession]);

  const loginWithGoogle = useCallback((credential: string) => signInVia("/api/auth/google", { credential }), [signInVia]);
  const loginWithPassword = useCallback(
    (email: string, password: string, captchaToken: string | null) =>
      signInVia("/api/auth/login", { email, password, captcha_token: captchaToken }),
    [signInVia],
  );
  const register = useCallback(
    (data: { full_name: string; email: string; password: string; confirm_password: string }, captchaToken: string | null) =>
      signInVia("/api/auth/register", { ...data, captcha_token: captchaToken }),
    [signInVia],
  );
  const resetPassword = useCallback(
    (token: string, password: string, confirmPassword: string) =>
      signInVia("/api/auth/reset-password", { token, password, confirm_password: confirmPassword }),
    [signInVia],
  );
  const changePassword = useCallback(async (newPassword: string, currentPassword?: string) => {
    // Every other session is signed out; this device gets a fresh one back.
    const session = await apiFetch<AuthResponse>("/api/users/me/password", {
      method: "POST",
      body: { new_password: newPassword, current_password: currentPassword || undefined },
    });
    applySession(session);
  }, [applySession]);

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
    // Stop Google from signing this browser straight back in on its next visit.
    (window as { google?: { accounts?: { id?: { disableAutoSelect?: () => void } } } }).google?.accounts?.id?.disableAutoSelect?.();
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
    () => ({ user, loading, signingIn, loginWithGoogle, loginWithPassword, register, resetPassword, changePassword, logout, updateProfile, becomeSeller, reloadUser }),
    [user, loading, signingIn, loginWithGoogle, loginWithPassword, register, resetPassword, changePassword, logout, updateProfile, becomeSeller, reloadUser],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
