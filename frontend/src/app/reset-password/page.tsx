"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AuthCard } from "@/components/AuthCard";
import { Button } from "@/components/ui/Button";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";

function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const { resetPassword } = useAuth();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (token.length < 20) {
    return (
      <p role="alert" className="rounded-xl bg-accent/10 p-4 text-sm">
        This link is incomplete. Open the link from the email again, or{" "}
        <Link href="/forgot-password" className="font-semibold text-ink hover:underline">ask for a new one</Link>.
      </p>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return setError("Use at least 8 characters, with a letter and a number");
    }
    if (password !== confirm) return setError("Passwords don't match");
    setBusy(true);
    setError(null);
    try {
      const user = await resetPassword(token, password, confirm);
      toast.success(`Password changed. Welcome back, ${user.full_name.split(" ")[0]}!`);
      router.replace("/profile");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <PasswordInput label="New password" value={password} onChange={(e) => setPassword(e.target.value)}
        autoComplete="new-password" maxLength={72} hint="At least 8 characters, with a letter and a number" />
      <PasswordInput label="Confirm new password" value={confirm} onChange={(e) => setConfirm(e.target.value)}
        autoComplete="new-password" maxLength={72} />
      {error && (
        <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-400">
          {error}{" "}
          {/expired|invalid/i.test(error) && <Link href="/forgot-password" className="font-semibold underline">Get a new link</Link>}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" loading={busy}>Set new password</Button>
      <p className="text-xs text-muted">You&apos;ll be signed out on every other device.</p>
    </form>
  );
}

/** Landing page of the emailed "reset your password" link. */
export default function ResetPasswordPage() {
  return (
    <AuthCard eyebrow="New key" title="Set a new password" subtitle="Choose a new password for your CarVypaar account.">
      <Suspense fallback={null}>
        <ResetForm />
      </Suspense>
    </AuthCard>
  );
}
