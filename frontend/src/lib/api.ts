/**
 * Typed fetch wrapper for the CarVypaar API.
 *
 * Token strategy:
 *  - Access token lives only in memory (never localStorage), so XSS can't steal it.
 *  - Refresh token is an httpOnly cookie set by the API (scoped to /api/auth).
 *  - On a 401 we transparently refresh once and retry the request.
 */
import type { AuthResponse } from "./types";

// "" = same origin (the API is served under /api by the same host, e.g. behind Caddy).
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

/** GitHub Pages preview: there is no backend, so API calls fail fast with a clear message. */
export const STATIC_DEMO = process.env.NEXT_PUBLIC_STATIC_DEMO === "1";
export const DEMO_MESSAGE =
  "This is a preview on GitHub Pages. Signing in, listings, auctions and price checks need the CarVypaar server, which isn't connected here.";

let accessToken: string | null = null;
type SessionListener = (session: AuthResponse | null) => void;
const listeners = new Set<SessionListener>();

/** ws(s)://host for WebSocket endpoints: derived from the API URL, or from the page's own
 *  host when the API is same-origin. Called in the browser only. */
export function wsBase(): string {
  // Proxy mode (Vercel): HTTP goes through this site, WebSockets straight to the backend.
  if (process.env.NEXT_PUBLIC_WS_URL) return process.env.NEXT_PUBLIC_WS_URL.replace(/\/$/, "");
  if (API_URL) return API_URL.replace(/^http/, "ws");
  return `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}`;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

/** Subscribe to session changes caused by background refreshes. */
export function onSessionChange(listener: SessionListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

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

// ---- Waking server -------------------------------------------------------------------
// The API's free host puts it to sleep when idle. For up to about a minute after the first
// request, the host answers for it: 502/503/504, or a 429 of its own.

/** How long requests keep retrying while the API server wakes from sleep. */
const WAKE_TIMEOUT_MS = 90_000;

/** True for the errors a sleeping or still-booting server gives. Our own rate limit is also a
 *  429, but it has a JSON body: that one means "slow down", so it must not be retried. */
export function isWakingUp(err: unknown): boolean {
  if (!(err instanceof ApiError)) return false;
  if (err.status === 429) return !(err.details && typeof err.details === "object");
  return err.status === 502 || err.status === 503 || err.status === 504;
}

let wakingCount = 0;
const wakeListeners = new Set<(waking: boolean) => void>();

/** Hear when requests start (true) and stop (false) waiting for the server to wake. */
export function onServerWaking(listener: (waking: boolean) => void): () => void {
  wakeListeners.add(listener);
  if (wakingCount > 0) listener(true);
  return () => {
    wakeListeners.delete(listener);
  };
}

/** Retry `run` while the server wakes. Only for requests that are safe to send again. */
export async function whileWaking<T>(
  run: () => Promise<T>,
  { retryIf = isWakingUp, signal }: { retryIf?: (err: unknown) => boolean; signal?: AbortSignal | null } = {},
): Promise<T> {
  const deadline = Date.now() + WAKE_TIMEOUT_MS;
  let waiting = false;
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        return await run();
      } catch (err) {
        if (!retryIf(err) || signal?.aborted || Date.now() > deadline) throw err;
        if (!waiting) {
          waiting = true;
          if (++wakingCount === 1) wakeListeners.forEach((l) => l(true));
        }
        await new Promise((r) => setTimeout(r, Math.min(2_000 * 2 ** attempt, 8_000)));
        if (signal?.aborted) throw err;
      }
    }
  } finally {
    if (waiting && --wakingCount === 0) wakeListeners.forEach((l) => l(false));
  }
}

// A single in-flight refresh shared by all callers. Without this, parallel 401s
// (or React StrictMode's double effects) would race and trip reuse detection.
let refreshPromise: Promise<AuthResponse | null> | null = null;

export function refreshSession(): Promise<AuthResponse | null> {
  if (STATIC_DEMO) return Promise.resolve(null); // no backend in the Pages preview
  if (!refreshPromise) {
    // Without the retry, a sleeping server would look like "signed out".
    refreshPromise = whileWaking(() =>
      apiRequest<AuthResponse>("/api/auth/refresh", { method: "POST", auth: false }))
      .catch(() => null)
      .then((session) => {
        accessToken = session?.access_token ?? null;
        listeners.forEach((l) => l(session));
        return session;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  /** Attach the access token (default true). */
  auth?: boolean;
}

/** Call the API. Reads wait for a sleeping server to wake; writes fail straight away, since
 *  sending them twice could repeat the action (sign-in opts in through `whileWaking`). */
export function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const isRead = !options.method || options.method.toUpperCase() === "GET";
  if (!isRead) return apiRequest<T>(path, options);
  return whileWaking(() => apiRequest<T>(path, options), { signal: options.signal });
}

async function apiRequest<T>(path: string, options: RequestOptions = {}, retried = false): Promise<T> {
  if (STATIC_DEMO) throw new ApiError(DEMO_MESSAGE, 0);
  const { body, auth = true, headers, ...rest } = options;
  const finalHeaders = new Headers(headers);
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  if (body !== undefined && !isForm) finalHeaders.set("Content-Type", "application/json");
  if (auth && accessToken) finalHeaders.set("Authorization", `Bearer ${accessToken}`);

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...rest,
      headers: finalHeaders,
      credentials: "include",
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }

  if (res.status === 401 && auth && !retried && !path.startsWith("/api/auth/")) {
    const session = await refreshSession();
    if (session) return apiRequest<T>(path, options, true);
  }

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
    throw new ApiError(extractMessage(data, `Request failed (${res.status})`), res.status, data);
  }
  return data as T;
}
