/** Which sign-in options the API offers (public values: Google client ID, reCAPTCHA site key). */
import { apiFetch } from "./api";

export interface AuthProviders {
  google_client_id: string | null;
  recaptcha_site_key: string | null;
  /** Can the server email "forgot password" links? */
  password_reset: boolean;
}

let providersPromise: Promise<AuthProviders> | null = null;

/** Fetched once per page load; a failure (e.g. the server is asleep) is retried next time. */
export function authProviders(): Promise<AuthProviders> {
  providersPromise ??= apiFetch<AuthProviders>("/api/auth/providers", { auth: false }).catch((err) => {
    providersPromise = null;
    throw err;
  });
  return providersPromise;
}
