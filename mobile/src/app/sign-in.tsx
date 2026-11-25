import { useAuth as useClerkAuth } from "@clerk/expo";
import { useHostedAuth } from "@clerk/expo/hosted-auth";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { Button, styles as ui } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { CLERK_ENABLED } from "@/lib/config";
import { colors } from "@/lib/theme";

/**
 * Sign in or sign up through Clerk's hosted pages (opened in a secure browser sheet, so it
 * works in Expo Go and supports every method the Clerk instance has enabled, Google included).
 * Afterwards AuthContext trades the Clerk session for a CarVypaar one.
 */
export default function SignInScreen() {
  if (!CLERK_ENABLED) {
    return (
      <View style={ui.center}>
        <Text style={ui.muted}>Sign-in isn't configured in this build.</Text>
      </View>
    );
  }
  return <HostedSignIn />;
}

function HostedSignIn() {
  const router = useRouter();
  const { startHostedAuth } = useHostedAuth();
  const { isSignedIn } = useClerkAuth();
  const { user, error, retry } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Done once the CarVypaar session exists.
  useEffect(() => {
    if (user) router.back();
  }, [user, router]);

  const start = async (mode: "sign-in" | "sign-up") => {
    setBusy(true);
    setMessage(null);
    try {
      const { createdSessionId } = await startHostedAuth({ mode });
      if (!createdSessionId) setMessage("Sign-in was cancelled.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Couldn't open sign-in. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const exchanging = isSignedIn && !user && !error;

  return (
    <View style={styles.wrap}>
      <Image source={require("../../assets/icon.png")} style={styles.icon} contentFit="contain" accessibilityIgnoresInvertColors />
      <Text style={styles.title}>Welcome to CarVypaar</Text>
      <Text style={[ui.muted, { textAlign: "center" }]}>
        Sign in to bid in live auctions, save cars and make offers. Use the same account as the website.
      </Text>

      {exchanging ? (
        <View style={styles.status}>
          <ActivityIndicator color={colors.accent} />
          <Text style={ui.text}>Signing you in to CarVypaar…</Text>
        </View>
      ) : (
        <View style={{ gap: 10, alignSelf: "stretch" }}>
          <Button title="Sign in" onPress={() => start("sign-in")} loading={busy} />
          <Button title="Create an account" variant="secondary" onPress={() => start("sign-up")} disabled={busy} />
        </View>
      )}

      {error ? (
        <View style={{ gap: 8, alignItems: "center" }}>
          <Text style={styles.error}>{error}</Text>
          <Button title="Try again" variant="secondary" onPress={retry} style={{ minWidth: 160 }} />
        </View>
      ) : null}
      {message ? <Text style={ui.muted}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 16, backgroundColor: colors.bg },
  icon: { width: 120, height: 120, borderRadius: 28 },
  title: { color: colors.text, fontSize: 26, fontWeight: "800", textAlign: "center" },
  status: { flexDirection: "row", gap: 10, alignItems: "center" },
  error: { color: colors.danger, textAlign: "center", fontWeight: "600" },
});
