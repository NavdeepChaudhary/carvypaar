"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import { authProviders } from "@/lib/authProviders";
import type { User } from "@/lib/types";
import { EMAIL_RE } from "@/lib/validation";

import { Recaptcha, type RecaptchaHandle } from "./Recaptcha";

type Mode = "sign-in" | "sign-up";
type Errors = Partial<Record<"full_name" | "email" | "password" | "confirm_password" | "captcha" | "form", string>>;

/** The same rules the API enforces, checked first so people see problems as they type. */
function passwordProblem(p: string): string | null {
  if (p.length < 8) return "At least 8 characters";
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return "Use at least one letter and one number";
  return null;
}

/** Email + password sign-in or sign-up, with "I'm not a robot" when the server asks for it. */
export function PasswordAuthForm({ mode, onSignedIn }: { mode: Mode; onSignedIn: (user: User) => void }) {
  const { loginWithPassword, register } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [canReset, setCanReset] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const captcha = useRef<RecaptchaHandle>(null);
  const signUp = mode === "sign-up";

  useEffect(() => {
    authProviders()
      .then((p) => { setSiteKey(p.recaptcha_site_key); setCanReset(p.password_reset); })
      .catch(() => setSiteKey(null));
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (signUp && fullName.trim().length < 2) next.full_name = "Enter your full name";
    if (!EMAIL_RE.test(email.trim())) next.email = "Enter a valid email address";
    if (!password) next.password = "Enter your password";
    else if (signUp) {
      const problem = passwordProblem(password);
      if (problem) next.password = problem;
      if (password !== confirm) next.confirm_password = "Passwords don't match";
    }
    if (siteKey && !token) next.captcha = "Please tick “I'm not a robot”";
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    try {
      const user = signUp
        ? await register({ full_name: fullName.trim(), email: email.trim(), password, confirm_password: confirm }, token)
        : await loginWithPassword(email.trim(), password, token);
      onSignedIn(user);
    } catch (err) {
      setErrors({ form: err instanceof ApiError ? err.message : "Something went wrong. Please try again." });
      captcha.current?.reset(); // each captcha answer works only once
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {signUp && (
        <Input label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} error={errors.full_name}
          autoComplete="name" maxLength={120} placeholder="Asha Verma" />
      )}
      <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email}
        autoComplete="email" inputMode="email" maxLength={255} placeholder="you@example.com" />
      <PasswordInput label="Password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password}
        autoComplete={signUp ? "new-password" : "current-password"} maxLength={72}
        hint={signUp ? "At least 8 characters, with a letter and a number" : undefined} />
      {signUp && (
        <PasswordInput label="Confirm password" value={confirm} onChange={(e) => setConfirm(e.target.value)}
          error={errors.confirm_password} autoComplete="new-password" maxLength={72} />
      )}
      {siteKey && (
        <div className="space-y-1">
          <Recaptcha ref={captcha} siteKey={siteKey} onToken={setToken} />
          {errors.captcha && <p role="alert" className="text-xs text-ink">{errors.captcha}</p>}
        </div>
      )}
      {errors.form && (
        <p role="alert" className="whitespace-pre-line rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-400">{errors.form}</p>
      )}
      <Button type="submit" className="w-full" size="lg" loading={busy}>
        {signUp ? "Create account" : "Sign in"}
      </Button>
      {!signUp && (
        canReset ? (
          <p className="text-center text-sm">
            <Link href="/forgot-password" className="font-semibold text-ink hover:underline">Forgot password?</Link>
          </p>
        ) : (
          <p className="text-xs text-muted">
            Forgot your password? If your email is a Gmail address, use &ldquo;Continue with Google&rdquo; above. Otherwise contact support.
          </p>
        )
      )}
    </form>
  );
}
