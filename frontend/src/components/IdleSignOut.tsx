"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { useAuth } from "@/context/AuthContext";

/** Minutes without any activity before a signed-in user is signed out (0 turns it off). */
export const IDLE_MINUTES = Number(process.env.NEXT_PUBLIC_IDLE_TIMEOUT_MINUTES ?? 10);
const CHECK_MS = 5_000;
/** Shared by every open tab, so activity in one tab keeps the others signed in too. */
const STORAGE_KEY = "cv_last_activity";
const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "scroll", "touchstart"] as const;

function readLastActivity(): number {
  const v = Number(window.localStorage.getItem(STORAGE_KEY));
  return Number.isFinite(v) && v > 0 ? v : Date.now();
}

function writeLastActivity(at = Date.now()): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(at));
  } catch {
    // Storage blocked (private mode): activity just isn't shared between tabs.
  }
}

/**
 * Calls `onIdle` once nobody has used the mouse, keyboard, touch screen or scrolled in any tab
 * for `idleMs`, after a warning toast `warnMs` earlier with a "Stay signed in" button. The check
 * also runs as soon as the tab becomes visible again, so a laptop waking from sleep is caught.
 */
export function useIdleTimeout({
  enabled,
  idleMs,
  warnMs = Math.min(60_000, idleMs / 2),
  onIdle,
}: {
  enabled: boolean;
  idleMs: number;
  warnMs?: number;
  onIdle: () => void | Promise<void>;
}) {
  const onIdleRef = useRef(onIdle);
  onIdleRef.current = onIdle;

  // Record activity even while signed out, so the clock starts fresh the moment someone signs in.
  useEffect(() => {
    if (idleMs <= 0) return;
    let lastWrite = 0;
    const onActivity = () => {
      const now = Date.now();
      if (now - lastWrite < 2_000) return; // throttle storage writes
      lastWrite = now;
      writeLastActivity(now);
    };
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    return () => ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, onActivity));
  }, [idleMs]);

  useEffect(() => {
    if (!enabled || idleMs <= 0) return;
    let warningId: string | number | undefined;
    let fired = false;

    const dismissWarning = () => {
      if (warningId !== undefined) toast.dismiss(warningId);
      warningId = undefined;
    };

    const check = () => {
      if (fired) return;
      const idle = Date.now() - readLastActivity();
      if (idle >= idleMs) {
        fired = true;
        dismissWarning();
        void onIdleRef.current();
      } else if (idle >= idleMs - warnMs) {
        warningId ??= toast.warning("Still there?", {
          description: `You'll be signed out in ${Math.ceil((idleMs - idle) / 1000)} seconds for your security.`,
          duration: Infinity,
          action: {
            label: "Stay signed in",
            onClick: () => {
              writeLastActivity();
              warningId = undefined;
            },
          },
        });
      } else {
        dismissWarning(); // there was activity, here or in another tab
      }
    };

    check(); // e.g. reopening a tab that sat idle for hours
    const timer = window.setInterval(check, Math.min(CHECK_MS, warnMs / 2));
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      dismissWarning();
    };
  }, [enabled, idleMs, warnMs]);
}

/** Signs a signed-in user out after IDLE_MINUTES without activity, then sends them to sign in. */
export function IdleSignOut() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useIdleTimeout({
    enabled: !!user,
    idleMs: IDLE_MINUTES * 60_000,
    onIdle: async () => {
      await logout();
      toast.info(`Signed out after ${IDLE_MINUTES} minutes without activity`, {
        description: "Sign in again to continue.",
        duration: 10_000,
      });
      router.replace(pathname && pathname !== "/" ? `/login?next=${encodeURIComponent(pathname)}` : "/login");
    },
  });

  return null;
}
