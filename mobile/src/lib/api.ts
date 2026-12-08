/**
 * Typed fetch wrapper for the CarVypaar API (mirrors frontend/src/lib/api.ts).
 *
 * Token strategy on mobile (there are no httpOnly cookies):
 *  - The access token lives only in memory.
 *  - The refresh token is kept in the device keychain / keystore via expo-secure-store and
 *    sent in the body of POST /api/auth/refresh and /api/auth/logout, which the API accepts.
 *  - On a 401 we refresh once and retry the request.
 *
 * The live API runs on Render's free plan, which sleeps when idle: while it boots (up to about
 * a minute) its host answers 502/503/504 or drops the connection. Requests keep retrying through
 * that for up to WAKE_TIMEOUT_MS, and `onWakeChange` lets the UI show a "waking up" banner.
 */
import * as SecureStore from "expo-secure-store";

import { API_URL } from "./config";
import type { AuthResponse } from "./types";

const REFRESH_KEY = "cv_refresh_token";
export const WAKE_TIMEOUT_MS = 90_000;

let accessToken: string | null = null;

// ------------------------------------------------------------------ listeners
type SessionListener = (session: AuthResponse | null) => void;
const sessionListeners = new Set<SessionListener>();

/** Subscribe to session changes caused by background refreshes. */
export function onSessionChange(listener: SessionListener): () => void {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
}

type WakeListener = (waking: boolean) => void;
const wakeListeners = new Set<WakeListener>();
let wakingCount = 0;

/** Subscribe to "the server is waking up" (true while any request is waiting on it). */
export function onWakeChange(listener: WakeListener): () => void {
  wakeListeners.add(listener);
  listener(wakingCount > 0);
  return () => {
    wakeListeners.delete(listener);
  };
}

function setWaking(delta: 1 | -1) {
  const before = wakingCount > 0;
  wakingCount = Math.max(0, wakingCount + delta);
  const after = wakingCount > 0;
  if (before !== after) wakeListeners.forEach((l) => l(after));
}

// ------------------------------------------------------------------ tokens
export function getAccessToken(): string | null {
  return accessToken;
}

export async function getStoredRefreshToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(REFRESH_KEY);
  } catch {
    return null;
  }
}

/** Store (or clear) a session: access token in memory, refresh token in secure storage. */
export async function storeSession(session: AuthResponse | null): Promise<void> {
  accessToken = session?.access_token ?? null;
  try {
    if (session?.refresh_token) await SecureStore.setItemAsync(REFRESH_KEY, session.refresh_token);
    else await SecureStore.deleteItemAsync(REFRESH_KEY);
  } catch {
    // Secure storage unavailable (e.g. web): the session just won't survive a restart.
  }
}

// ------------------------------------------------------------------ errors
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Turn FastAPI error payloads ({detail: string} or validation arrays) into one message. */
export function extractMessage(body: unknown, fallback: string): string {
  if (body && typeof body === "object" && "detail" in body) {
    const detail = (body as { detail: unknown }).detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      return detail
        .map((d) => {
          const item = d as { msg?: string; loc?: (string | number)[] };
          const field = item.loc?.filter((p) => p !== "body").join(".");
          const msg = (item.msg ?? "Invalid value").replace(/^Value error, /, "");
          return field ? `${field}: ${msg}` : msg;
        })
        .join("\n");
    }
  }
  if (body && typeof body === "object" && "error" in body) {
    return String((body as { error: unknown }).error); // slowapi rate-limit payload
  }
  return fallback;
}

/** Errors a sleeping or still-booting server gives: unreachable, or a gateway error. */
export function isWakingUp(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504);
}

/**
 * Run `fn` again (with backoff) while it fails because the server is waking up, for up to
 * WAKE_TIMEOUT_MS, showing the waking banner meanwhile. For calls that need fresh input on each
 * try, such as a Clerk token that only lives about a minute.
 */
export async function retryWhileWaking<T>(fn: (attempt: number) => Promise<T>, isCancelled?: () => boolean): Promise<T> {
  const deadline = Date.now() + WAKE_TIMEOUT_MS;
  let waking = false;
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        return await fn(attempt);
      } catch (err) {
        if (!isWakingUp(err) || Date.now() > deadline || isCancelled?.()) throw err;
        if (!waking) {
          waking = true;
          setWaking(1);
        }
        await sleep(Math.min(2_000 * 2 ** attempt, 8_000));
      }
    }
  } finally {
    if (waking) setWaking(-1);
  }
}

// ------------------------------------------------------------------ fetch
interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  /** Attach the access token (default true). */
  auth?: boolean;
  /** Keep retrying while the server wakes up (default true). */
  wake?: boolean;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function once(path: string, options: RequestOptions): Promise<Response> {
  const { body, auth = true, headers, wake: _wake, ...rest } = options;
  const finalHeaders = new Headers(headers);
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  if (body !== undefined && !isForm) finalHeaders.set("Content-Type", "application/json");
  finalHeaders.set("Accept", "application/json");
  if (auth && accessToken) finalHeaders.set("Authorization", `Bearer ${accessToken}`);
  try {
    return await fetch(`${API_URL}${path}`, {
      ...rest,
      headers: finalHeaders,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  } catch (err) {
    if (rest.signal?.aborted) throw err;
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }
}

/**
 * One request, retried with backoff while the server is waking up.
 * A failed POST/PATCH/DELETE is only retried on 502/503 (the gateway answered, so the app
 * never ran it); a dropped connection or a 504 might have reached the app, so it isn't.
 */
async function withWake(path: string, options: RequestOptions): Promise<Response> {
  const method = (options.method ?? "GET").toUpperCase();
  // Auth exchanges and price checks have no side effects worth guarding, so they retry like GETs.
  const idempotent =
    method === "GET" || method === "HEAD" || path.startsWith("/api/auth/") || path.startsWith("/api/predict-price");
  const retryable = (status: number) =>
    status === 502 || status === 503 || (idempotent && (status === 0 || status === 504));
  if (options.wake === false) return once(path, options);

  const deadline = Date.now() + WAKE_TIMEOUT_MS;
  let waking = false;
  try {
    for (let attempt = 0; ; attempt++) {
      let status: number;
      let res: Response | undefined;
      try {
        res = await once(path, options);
        status = res.status;
      } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        status = err.status;
        if (!retryable(status) || Date.now() > deadline) throw err;
      }
      if (res && (!retryable(status) || Date.now() > deadline)) return res;
      if (!waking) {
        waking = true;
        setWaking(1);
      }
      await sleep(Math.min(1_500 * 2 ** attempt, 8_000));
      if (options.signal?.aborted) throw new ApiError("Cancelled", 0);
    }
  } finally {
    if (waking) setWaking(-1);
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    const fallback =
      res.status >= 502 && res.status <= 504
        ? "The server is still waking up. Please try again in a moment."
        : `Request failed (${res.status})`;
    throw new ApiError(extractMessage(data, fallback), res.status, data);
  }
  return data as T;
}

// A single in-flight refresh shared by all callers, so parallel 401s don't race
// (the API rotates refresh tokens and treats reuse as theft).
let refreshPromise: Promise<AuthResponse | null> | null = null;

/** Trade the stored refresh token for a new session. Resolves null if there isn't one. */
export function refreshSession(): Promise<AuthResponse | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const refresh_token = await getStoredRefreshToken();
      if (!refresh_token) return null;
      let res: Response;
      try {
        res = await withWake("/api/auth/refresh", { method: "POST", body: { refresh_token }, auth: false });
      } catch {
        return null; // offline: keep the stored token for next time
      }
      if (!res.ok) {
        // 401 = revoked or expired: forget it. Anything else (still waking) keeps it.
        if (res.status === 401 || res.status === 403) await storeSession(null);
        else accessToken = null;
        return null;
      }
      const session = (await res.json()) as AuthResponse;
      await storeSession(session);
      return session;
    })()
      .then((session) => {
        sessionListeners.forEach((l) => l(session));
        return session;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { auth = true } = options;
  let res = await withWake(path, options);
  if (res.status === 401 && auth && !path.startsWith("/api/auth/")) {
    const session = await refreshSession();
    if (session) res = await withWake(path, options);
  }
  return parse<T>(res);
}
