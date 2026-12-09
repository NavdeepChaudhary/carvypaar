"use client";

import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { AuthCard } from "@/components/AuthCard";
import { Recaptcha, type RecaptchaHandle } from "@/components/auth/Recaptcha";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ApiError, apiFetch } from "@/lib/api";
import { authProviders } from "@/lib/authProviders";
import { EMAIL_RE } from "@/lib/validation";

/** "Forgot password?": email a one-time link to set a new password. */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const captcha = useRef<RecaptchaHandle>(null);

  useEffect(() => {
    authProviders()
      .then((p) => { setSiteKey(p.recaptcha_site_key); setAvailable(p.password_reset); })
      .catch(() => setAvailable(true)); // the server may be waking up; let them try
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) return setError("Enter a valid email address");
    if (siteKey && !token) return setError("Please tick “I'm not a robot”");
    setBusy(true);
    setError(null);
    try {
      await apiFetch("/api/auth/forgot-password", { method: "POST", body: { email: email.trim(), captcha_token: token }, auth: false });
      setSentTo(email.trim());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      captcha.current?.reset();
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard eyebrow="Spare key" title="Forgot your password?" subtitle="Enter your account's email and we'll send you a link to set a new one.">
      {sentTo ? (
        <div className="space-y-4" role="status">
          <p className="flex items-start gap-3 rounded-xl bg-emerald-500/10 p-4 text-sm">
            <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
            <span>If <strong>{sentTo}</strong> has a CarVypaar account, a reset link is on its way. It works once, for 30 minutes.
              Check your spam folder too.</span>
          </p>
          <p className="text-sm text-muted">
            No email after a few minutes? <button type="button" onClick={() => { setSentTo(null); setToken(null); }}
              className="font-semibold text-ink hover:underline">Try again</button>
          </p>
        </div>
      ) : available === false ? (
        <p role="alert" className="rounded-xl bg-accent/10 p-4 text-sm">
          Password reset by email isn&apos;t available yet. If your email is a Gmail address, use &ldquo;Continue with Google&rdquo; on the
          sign-in page; otherwise <Link href="/contact" className="font-semibold text-ink hover:underline">contact us</Link>.
        </p>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
            autoComplete="email" inputMode="email" maxLength={255} placeholder="you@example.com" />
          {siteKey && <Recaptcha ref={captcha} siteKey={siteKey} onToken={setToken} />}
          {error && <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-400">{error}</p>}
          <Button type="submit" size="lg" className="w-full" loading={busy}>Send reset link</Button>
        </form>
      )}
      <p className="mt-6 text-sm text-muted">
        Remembered it? <Link href="/login" className="font-semibold text-ink hover:underline">Back to sign in</Link>
      </p>
    </AuthCard>
  );
}
