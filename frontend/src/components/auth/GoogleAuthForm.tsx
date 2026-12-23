"use client";

import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { DEMO_MESSAGE, STATIC_DEMO } from "@/lib/api";
import { navigateAfterAuth, safeNext } from "@/lib/navigation";

import { GoogleSignInButton, type GoogleUnavailableReason } from "./GoogleSignInButton";
import { PasswordAuthForm } from "./PasswordAuthForm";

type Mode = "sign-in" | "sign-up";

/** Sign in or sign up: "Continue with Google", or email + password (with a captcha). Sends the
 *  person on to `?next=` (default: their profile) once their CarVypaar session is open. */
export function GoogleAuthForm({ mode }: { mode: Mode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const here = mode === "sign-in" ? "/login" : "/register";
  const [unavailable, setUnavailable] = useState<GoogleUnavailableReason | null>(null);

  useEffect(() => {
    if (!loading && user) navigateAfterAuth(router, next, here);
  }, [loading, user, next, here, router]);

  if (STATIC_DEMO) {
    return <p role="alert" className="rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-fg">{DEMO_MESSAGE}</p>;
  }
  if (loading || user) return <Skeleton className="h-40 rounded-2xl" aria-label="Loading sign-in" />;

  const other = mode === "sign-in" ? "/register" : "/login";
  const welcome = (name: string) => {
    toast.success(`Welcome${mode === "sign-in" ? " back" : ""}, ${name.split(" ")[0]}!`);
    navigateAfterAuth(router, next, here);
  };
  return (
    <div className="space-y-6">
      {unavailable === "server" ? (
        <div role="alert" className="rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-fg">
          <p>Our server didn&apos;t respond, so sign-in isn&apos;t ready yet. Wait a moment, then try again.</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-2 font-semibold text-ink underline underline-offset-2">
            Try again
          </button>
        </div>
      ) : unavailable === "blocked" ? (
        <p role="alert" className="rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-fg">
          Google sign-in couldn&apos;t load. Turn off any ad blocker for this site and reload the page.
          If you opened this link inside another app, open it in Chrome or Safari instead.
        </p>
      ) : unavailable === "not-configured" ? null : (
        <GoogleSignInButton
          context={mode === "sign-in" ? "signin" : "signup"}
          onUnavailable={setUnavailable}
          onSignedIn={(u) => welcome(u.full_name)}
        />
      )}
      {unavailable !== "not-configured" && (
        <div className="flex items-center gap-3 text-xs uppercase tracking-[0.2em] text-muted" aria-hidden>
          <span className="h-px flex-1 bg-line" /> or with email <span className="h-px flex-1 bg-line" />
        </div>
      )}
      <PasswordAuthForm mode={mode} onSignedIn={(u) => welcome(u.full_name)} />
      <p className="flex items-start gap-2 text-xs text-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ink" aria-hidden />
        We never see your Google password. Passwords you set here are stored encrypted (hashed).
      </p>
      <p className="text-sm text-muted">
        {mode === "sign-in" ? "New to CarVypaar? " : "Already have an account? "}
        <Link href={`${other}?next=${encodeURIComponent(next)}`} className="font-semibold text-ink hover:underline">
          {mode === "sign-in" ? "Create an account" : "Sign in"}
        </Link>

      </p>
    </div>
  );
}
