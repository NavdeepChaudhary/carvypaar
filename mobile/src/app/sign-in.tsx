import { useAuth as useClerkAuth, useSignIn, useSignUp } from "@clerk/expo";
import { useHostedAuth } from "@clerk/expo/hosted-auth";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";

import { Button, Chip, Field, styles as ui } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { CLERK_ENABLED } from "@/lib/config";
import { colors } from "@/lib/theme";

/**
 * Sign in or create an account with Clerk, then AuthContext trades the Clerk session for a
 * CarVypaar one.
 *
 * The email flows run inside the app and work everywhere, Expo Go included. Clerk's hosted page
 * (Google and every other method the instance allows) needs native crypto and the app's own
 * `clerk://` callback, which only exist in a real build, so it is offered there only.
 */
const IN_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

type Mode = "sign-in" | "sign-up";
/** Which code the user is typing, and what verifies it. */
type CodeStep = "sign-in-code" | "client-trust" | "mfa-email" | "mfa-totp" | "sign-up-code";

/** Clerk errors carry a friendly `longMessage` on their first entry. */
function clerkMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (!err || typeof err !== "object") return fallback;
  const e = err as { errors?: { longMessage?: string; message?: string }[]; longMessage?: string; message?: string };
  return e.errors?.[0]?.longMessage || e.errors?.[0]?.message || e.longMessage || e.message || fallback;
}

export default function SignInScreen() {
  if (!CLERK_ENABLED) {
    return (
      <View style={ui.center}>
        <Text style={ui.muted}>Sign-in isn't configured in this build.</Text>
      </View>
    );
  }
  return <ClerkSignIn />;
}

function ClerkSignIn() {
  const router = useRouter();
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const { isSignedIn } = useClerkAuth();
  const { user, error: exchangeError, retry } = useAuth();

  const [mode, setMode] = useState<Mode>("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<CodeStep | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Done once the CarVypaar session exists.
  useEffect(() => {
    if (user) router.back();
  }, [user, router]);

  /** Run a Clerk call; returns false (and shows the error) if it failed. */
  const run = async (fn: () => Promise<{ error: unknown }>): Promise<boolean> => {
    try {
      const { error } = await fn();
      if (error) {
        setMessage(clerkMessage(error));
        return false;
      }
      return true;
    } catch (err) {
      setMessage(clerkMessage(err));
      return false;
    }
  };

  /** After a sign-in step: finish, or ask for whichever code Clerk wants next. */
  const continueSignIn = async () => {
    if (signIn.status === "complete") {
      await run(() => signIn.finalize());
      return;
    }
    if (signIn.status === "needs_client_trust") {
      // First sign-in on this device: Clerk emails a code to confirm it's really them.
      if (await run(() => signIn.mfa.sendEmailCode())) setStep("client-trust");
      return;
    }
    if (signIn.status === "needs_second_factor") {
      const strategies = signIn.supportedSecondFactors.map((f) => f.strategy);
      if (strategies.includes("totp")) setStep("mfa-totp");
      else if (strategies.includes("email_code") && (await run(() => signIn.mfa.sendEmailCode()))) setStep("mfa-email");
      else setMessage("This account uses a second step the app doesn't support yet. Please sign in on the website.");
      return;
    }
    setMessage("Couldn't finish signing in. Please try again.");
  };

  const signInWithPassword = async () => {
    if (!email.trim() || !password) return setMessage("Enter your email and password.");
    setBusy(true);
    setMessage(null);
    if (await run(() => signIn.password({ emailAddress: email.trim(), password }))) await continueSignIn();
    setBusy(false);
  };

  const emailMeACode = async () => {
    if (!email.trim()) return setMessage("Enter your email first.");
    setBusy(true);
    setMessage(null);
    if (await run(() => signIn.emailCode.sendCode({ emailAddress: email.trim() }))) {
      setStep("sign-in-code");
      setCode("");
    }
    setBusy(false);
  };

  const createAccount = async () => {
    if (!email.trim() || password.length < 8) return setMessage("Enter your email and a password of 8 or more characters.");
    setBusy(true);
    setMessage(null);
    const [firstName, ...rest] = name.trim().split(/\s+/);
    const ok = await run(() =>
      signUp.password({
        emailAddress: email.trim(),
        password,
        firstName: firstName || undefined,
        lastName: rest.join(" ") || undefined,
      }),
    );
    if (ok) {
      if (signUp.status === "complete") await run(() => signUp.finalize());
      else if (signUp.unverifiedFields.includes("email_address")) {
        if (await run(() => signUp.verifications.sendEmailCode())) {
          setStep("sign-up-code");
          setCode("");
        }
      } else setMessage(`Clerk still needs: ${signUp.missingFields.join(", ") || "more details"}.`);
    }
    setBusy(false);
  };

  const verifyCode = async () => {
    const c = code.trim();
    if (!c) return setMessage("Enter the code from the email.");
    setBusy(true);
    setMessage(null);
    let ok = false;
    switch (step) {
      case "sign-in-code":
        ok = await run(() => signIn.emailCode.verifyCode({ code: c }));
        if (ok) await continueSignIn();
        break;
      case "client-trust":
      case "mfa-email":
        ok = await run(() => signIn.mfa.verifyEmailCode({ code: c }));
        if (ok) await continueSignIn();
        break;
      case "mfa-totp":
        ok = await run(() => signIn.mfa.verifyTOTP({ code: c }));
        if (ok) await continueSignIn();
        break;
      case "sign-up-code":
        ok = await run(() => signUp.verifications.verifyEmailCode({ code: c }));
        if (ok) {
          if (signUp.status === "complete") await run(() => signUp.finalize());
          else setMessage(`Clerk still needs: ${signUp.missingFields.join(", ") || "more details"}.`);
        }
        break;
    }
    setBusy(false);
  };

  const startOver = () => {
    setStep(null);
    setCode("");
    setMessage(null);
    void signIn.reset();
  };

  const exchanging = isSignedIn && !user && !exchangeError;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">
        <Image source={require("../../assets/icon.png")} style={styles.icon} contentFit="contain" />
        <Text style={styles.title}>{mode === "sign-in" ? "Welcome back" : "Join CarVypaar"}</Text>
        <Text style={[ui.muted, { textAlign: "center" }]}>Use the same account as the CarVypaar website.</Text>

        {exchanging ? (
          <View style={styles.status}>
            <ActivityIndicator color={colors.accent} />
            <Text style={ui.text}>Signing you in to CarVypaar…</Text>
          </View>
        ) : exchangeError && isSignedIn ? (
          <View style={{ gap: 8, alignItems: "center" }}>
            <Text style={styles.error}>{exchangeError}</Text>
            <Button title="Try again" variant="secondary" onPress={retry} style={{ minWidth: 160 }} />
          </View>
        ) : step ? (
          <View style={styles.form}>
            <Text style={ui.text}>
              {step === "mfa-totp"
                ? "Enter the 6-digit code from your authenticator app."
                : step === "client-trust"
                  ? `New device: we emailed a code to ${email.trim()} to confirm it's you.`
                  : `We emailed a code to ${email.trim()}.`}
            </Text>
            <Field
              label="Code"
              value={code}
              onChangeText={(v) => setCode(v.replace(/\s/g, ""))}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={8}
              autoFocus
            />
            <Button title="Verify" onPress={verifyCode} loading={busy} />
            <Button title="Start over" variant="ghost" onPress={startOver} disabled={busy} />
          </View>
        ) : (
          <View style={styles.form}>
            <View style={{ flexDirection: "row", gap: 8, alignSelf: "center" }}>
              <Chip label="Sign in" active={mode === "sign-in"} onPress={() => { setMode("sign-in"); setMessage(null); }} />
              <Chip label="Create account" active={mode === "sign-up"} onPress={() => { setMode("sign-up"); setMessage(null); }} />
            </View>
            {mode === "sign-up" ? (
              <Field label="Full name" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" textContentType="name" />
            ) : null}
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
            />
            <Field
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
              textContentType={mode === "sign-in" ? "password" : "newPassword"}
            />
            {mode === "sign-in" ? (
              <>
                <Button title="Sign in" onPress={signInWithPassword} loading={busy} />
                <Button title="Email me a sign-in code instead" variant="secondary" onPress={emailMeACode} disabled={busy} />
              </>
            ) : (
              <Button title="Create account" onPress={createAccount} loading={busy} />
            )}
            {!IN_EXPO_GO ? <HostedButton mode={mode} disabled={busy} onMessage={setMessage} /> : null}
          </View>
        )}

        {message ? <Text style={styles.error}>{message}</Text> : null}
        {/* Clerk's bot protection for sign-ups renders here on web. */}
        <View nativeID="clerk-captcha" />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Clerk's hosted page: Google and other providers. Real builds only (see the note above). */
function HostedButton({ mode, disabled, onMessage }: { mode: Mode; disabled: boolean; onMessage: (m: string | null) => void }) {
  const { startHostedAuth } = useHostedAuth();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      title="Continue with Google or another account"
      variant="secondary"
      disabled={disabled}
      loading={busy}
      onPress={async () => {
        setBusy(true);
        onMessage(null);
        try {
          const { createdSessionId } = await startHostedAuth({ mode });
          if (!createdSessionId) onMessage("Sign-in was cancelled.");
        } catch (err) {
          onMessage(clerkMessage(err, "Couldn't open sign-in. Please try again."));
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 14 },
  icon: { width: 96, height: 96, borderRadius: 24 },
  title: { color: colors.text, fontSize: 26, fontWeight: "800", textAlign: "center" },
  form: { gap: 12, alignSelf: "stretch" },
  status: { flexDirection: "row", gap: 10, alignItems: "center" },
  error: { color: colors.danger, textAlign: "center", fontWeight: "600" },
});
