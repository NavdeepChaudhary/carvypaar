/** Phone/desktop (Web Push) notifications: ask permission, subscribe this browser, tell the API. */
import { apiFetch } from "./api";

interface PushConfig {
  enabled: boolean;
  public_key: string | null;
}

let configPromise: Promise<PushConfig> | null = null;
export function pushConfig(): Promise<PushConfig> {
  configPromise ??= apiFetch<PushConfig>("/api/push/config", { auth: false }).catch(() => ({ enabled: false, public_key: null }));
  return configPromise;
}

/** Can this browser do Web Push at all? (iPhone: only once the site is added to the Home Screen.) */
export function pushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  return (await navigator.serviceWorker.getRegistration()) ?? navigator.serviceWorker.register("/sw.js");
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

/** Turn push on for this browser. Throws with a user-facing message when it can't. */
export async function enablePush(): Promise<void> {
  const config = await pushConfig();
  if (!config.enabled || !config.public_key) throw new Error("Phone notifications aren't set up on the server yet.");
  if (!pushSupported()) throw new Error("This browser can't show notifications. On iPhone, add CarVypaar to your Home Screen first.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Notifications are blocked. Allow them for this site in your browser settings, then try again.");
  }
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(config.public_key) }));
  await apiFetch<void>("/api/push/subscriptions", { method: "POST", body: sub.toJSON() });
}

/** Turn push off for this browser (and forget it on the server). */
export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await apiFetch<void>("/api/push/subscriptions/remove", { method: "POST", body: { endpoint: sub.endpoint } }).catch(() => undefined);
  await sub.unsubscribe().catch(() => undefined);
}
