import { ClerkProvider } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { WakeBanner } from "@/components/WakeBanner";
import { AuthProvider } from "@/context/AuthContext";
import { CLERK_ENABLED, CLERK_PUBLISHABLE_KEY } from "@/lib/config";
import { colors } from "@/lib/theme";

export const unstable_settings = { anchor: "(tabs)" };

function MaybeClerk({ children }: { children: ReactNode }) {
  if (!CLERK_ENABLED) return <>{children}</>;
  return (
    <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY} tokenCache={tokenCache}>
      {children}
    </ClerkProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <MaybeClerk>
        <AuthProvider>
          <View style={{ flex: 1, backgroundColor: colors.bg }}>
            <StatusBar style="light" />
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: colors.surface },
                headerTintColor: colors.text,
                headerTitleStyle: { fontWeight: "700" },
                contentStyle: { backgroundColor: colors.bg },
                headerBackButtonDisplayMode: "minimal",
              }}
            >
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="cars/[id]" options={{ title: "Car details" }} />
              <Stack.Screen name="auctions/[id]" options={{ title: "Live auction" }} />
              <Stack.Screen name="sign-in" options={{ title: "Sign in", presentation: "modal" }} />
            </Stack>
            <WakeBanner />
          </View>
        </AuthProvider>
      </MaybeClerk>
    </SafeAreaProvider>
  );
}
