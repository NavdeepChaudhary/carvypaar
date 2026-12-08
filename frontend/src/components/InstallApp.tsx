"use client";

import { Download, PlusSquare, Share, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { IS_STATIC_EXPORT } from "@/lib/site";

/** The `beforeinstallprompt` event Chrome/Edge/Samsung Internet fire when the site can be installed. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "cv_install_dismissed_at";
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000; // two weeks

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari(): boolean {
  const ua = navigator.userAgent;
  const iOS = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1); // iPadOS
  return iOS && /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
}

function snoozed(): boolean {
  try {
    return Date.now() - Number(window.localStorage.getItem(DISMISS_KEY) || 0) < SNOOZE_MS;
  } catch {
    return false;
  }
}

/**
 * Makes CarVypaar installable as an app (PWA): registers the service worker, then offers
 * "Install" where the browser supports it (Android, desktop Chrome/Edge) or shows the
 * "Share → Add to Home Screen" steps on iPhone/iPad Safari. Hidden once installed, and for
 * two weeks after it's closed.
 */
export function InstallApp() {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [mode, setMode] = useState<"hidden" | "prompt" | "ios">("hidden");

  useEffect(() => {
    if (IS_STATIC_EXPORT || !("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined); // offline support is a bonus
    }
  }, []);

  useEffect(() => {
    if (isStandalone() || snoozed()) return;
    const onPrompt = (e: Event) => {
      e.preventDefault(); // show our own button instead of the browser's mini-bar
      setPrompt(e as InstallPromptEvent);
      setMode("prompt");
    };
    const onInstalled = () => setMode("hidden");
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    if (isIosSafari()) setMode("ios");
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = useCallback(() => {
    setMode("hidden");
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // storage blocked: it'll just show again next visit
    }
  }, []);

  const install = useCallback(async () => {
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    setPrompt(null);
    if (outcome === "accepted") setMode("hidden");
    else dismiss();
  }, [prompt, dismiss]);

  if (mode === "hidden") return null;

  return (
    <div
      role="dialog"
      aria-label="Install the CarVypaar app"
      // bottom-20 on phones keeps it clear of the round scroll button in the bottom-right corner;
      // from sm up the bar is centred and narrow enough not to meet it.
      className="fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line bg-surface/95 p-3 pr-2 shadow-2xl backdrop-blur sm:bottom-5"
    >
      <img src="/brand/app-icon-192.png" alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">Get the CarVypaar app</p>
        {mode === "ios" ? (
          <p className="text-xs leading-snug text-muted">
            Tap <Share className="inline h-3.5 w-3.5 align-[-2px]" aria-label="Share" /> then{" "}
            <span className="whitespace-nowrap font-semibold text-fg">
              Add to Home Screen <PlusSquare className="inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
            </span>
          </p>
        ) : (
          <p className="text-xs leading-snug text-muted">Opens full-screen from your home screen. Free, no app store.</p>
        )}
      </div>
      {mode === "prompt" && (
        <button
          type="button"
          onClick={install}
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-accent px-3 text-sm font-bold text-on-accent hover:shadow-glow"
        >
          <Download className="h-4 w-4" aria-hidden />
          Install
        </button>
      )}
      <button
        type="button"
        onClick={dismiss}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-elevated hover:text-fg"
        aria-label="Not now"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
