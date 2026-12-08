import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import type { ColorValue } from "react-native";

import { colors } from "@/lib/theme";

type IconName = ComponentProps<typeof Ionicons>["name"];

const icon =
  (name: IconName) =>
  ({ color, size }: { color: ColorValue; size: number }) => <Ionicons name={name} color={color as string} size={size} />;

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: "700" },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home", headerShown: false, tabBarIcon: icon("home") }} />
      <Tabs.Screen name="cars" options={{ title: "Buy a car", tabBarLabel: "Buy", tabBarIcon: icon("car-sport") }} />
      <Tabs.Screen name="auctions" options={{ title: "Auctions", tabBarIcon: icon("hammer") }} />
      <Tabs.Screen
        name="price-check"
        options={{ title: "Price check", tabBarLabel: "Price", tabBarIcon: icon("pricetag") }}
      />
      <Tabs.Screen name="garage" options={{ title: "My garage", tabBarLabel: "Garage", tabBarIcon: icon("person-circle") }} />
    </Tabs>
  );
}
