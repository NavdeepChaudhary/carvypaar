import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { onWakeChange } from "@/lib/api";
import { colors } from "@/lib/theme";

/**
 * Shown while any request is waiting for the free API server to wake from sleep
 * (it can take up to a minute after a quiet spell).
 */
export function WakeBanner() {
  const [waking, setWaking] = useState(false);
  const insets = useSafeAreaInsets();
  useEffect(() => onWakeChange(setWaking), []);
  if (!waking) return null;
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      pointerEvents="none"
      style={[styles.banner, { top: insets.top + 8 }]}
    >
      <ActivityIndicator size="small" color={colors.onAccent} />
      <Text style={styles.text}>Waking up the server… this can take up to a minute.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: "absolute",
    left: 12,
    right: 12,
    zIndex: 100,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  text: { color: colors.onAccent, fontWeight: "700", flex: 1, fontSize: 14 },
});
