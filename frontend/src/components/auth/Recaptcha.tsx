"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

import { useTheme } from "@/context/ThemeContext";

interface RecaptchaApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => number;
  reset: (id?: number) => void;
}
declare global {
  interface Window {
    grecaptcha?: RecaptchaApi & { ready?: (cb: () => void) => void };
    __cvRecaptchaLoaded?: () => void;
  }
}

let scriptPromise: Promise<void> | null = null;
function loadRecaptcha(): Promise<void> {
  if (window.grecaptcha?.render) return Promise.resolve();
  scriptPromise ??= new Promise((resolve, reject) => {
    window.__cvRecaptchaLoaded = () => resolve();
    const s = document.createElement("script");
    s.src = "https://www.google.com/recaptcha/api.js?onload=__cvRecaptchaLoaded&render=explicit";
    s.async = true;
    s.defer = true;
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error("Couldn't load the captcha"));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

export interface RecaptchaHandle {
  /** Clear the tick (a token can be used only once, so do this after every submit). */
  reset: () => void;
}

/** Google reCAPTCHA v2 "I'm not a robot" checkbox. Calls onToken with the answer (null when it expires). */
export const Recaptcha = forwardRef<RecaptchaHandle, { siteKey: string; onToken: (token: string | null) => void }>(
  function Recaptcha({ siteKey, onToken }, ref) {
    const { theme } = useTheme();
    const box = useRef<HTMLDivElement>(null);
    const widget = useRef<number | null>(null);
    const latest = useRef(onToken);
    latest.current = onToken;
    const [failed, setFailed] = useState(false);

    useImperativeHandle(ref, () => ({
      reset: () => {
        if (widget.current !== null) window.grecaptcha?.reset(widget.current);
        latest.current(null);
      },
    }), []);

    useEffect(() => {
      let cancelled = false;
      loadRecaptcha().then(() => {
        if (cancelled || !box.current || !window.grecaptcha) return;
        box.current.innerHTML = ""; // a theme change re-renders the widget
        const holder = document.createElement("div");
        box.current.appendChild(holder);
        widget.current = window.grecaptcha.render(holder, {
          sitekey: siteKey,
          theme: theme === "dark" ? "dark" : "light",
          callback: (token: string) => latest.current(token),
          "expired-callback": () => latest.current(null),
          "error-callback": () => latest.current(null),
        });
      }).catch(() => !cancelled && setFailed(true));
      return () => {
        cancelled = true;
        latest.current(null);
      };
    }, [siteKey, theme]);

    if (failed) {
      return <p role="alert" className="text-xs text-ink">The captcha couldn&apos;t load. Check your connection or ad blocker, then reload the page.</p>;
    }
    // The widget is 304×78px; scale it down on very narrow phones so it never overflows.
    return <div ref={box} className="min-h-[78px] origin-left max-[360px]:scale-90" />;
  },
);
