import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

import { ListingCard } from "@/components/ListingCard";
import { Button, Card, Chip, Empty, ErrorView, Loading, styles as ui } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useAsync } from "@/hooks/useAsync";
import { CLERK_ENABLED, WEB_URL } from "@/lib/config";
import { auctionsApi, listingsApi } from "@/lib/endpoints";
import { formatPrice } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { BidOutcome } from "@/lib/types";

type Section = "bids" | "saved" | "listings";

const OUTCOME: Record<BidOutcome, { label: string; color: string }> = {
  leading: { label: "You're leading", color: colors.success },
  outbid: { label: "Outbid", color: colors.danger },
  won: { label: "Won", color: colors.accent },
  lost: { label: "Lost", color: colors.muted },
  upcoming: { label: "Upcoming", color: colors.neon },
  cancelled: { label: "Cancelled", color: colors.muted },
};

export default function Garage() {
  const { user, loading, error, retry } = useAuth();
  const router = useRouter();

  if (loading) return <Loading label="Checking your sign-in…" />;

  if (!user) {
    return (
      <View style={[ui.center, { gap: 14 }]}>
        <Text style={[ui.title, { fontSize: 22 }]}>Your garage</Text>
        <Text style={[ui.muted, { textAlign: "center" }]}>
          Sign in to bid in live auctions, save cars and track your offers.
        </Text>
        {error ? (
          <>
            <Text style={{ color: colors.danger, textAlign: "center" }}>{error}</Text>
            <Button title="Try again" variant="secondary" onPress={retry} style={{ minWidth: 200 }} />
          </>
        ) : null}
        {CLERK_ENABLED ? (
          <Button title="Sign in or create account" onPress={() => router.push("/sign-in")} style={{ minWidth: 260 }} />
        ) : (
          <Text style={ui.muted}>Sign-in isn't configured in this build (EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY).</Text>
        )}
      </View>
    );
  }

  return <SignedInGarage />;
}

function SignedInGarage() {
  const { user, logout } = useAuth();
  const [section, setSection] = useState<Section>("bids");
  const [signingOut, setSigningOut] = useState(false);
  const { data, error, loading, refreshing, refresh, retry } = useAsync(async () => {
    const [bids, saved, listings] = await Promise.all([
      auctionsApi.mine(),
      listingsApi.favorites(),
      user!.role === "buyer" ? Promise.resolve([]) : listingsApi.mine(),
    ]);
    return { bids, saved, listings };
  }, [user?.id]);

  if (!user) return null;

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 14 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
    >
      <Card style={{ gap: 4 }}>
        <Text style={[ui.title, { fontSize: 22 }]}>{user.full_name}</Text>
        <Text style={ui.muted}>{user.email}</Text>
        <Text style={ui.muted}>
          {user.role === "buyer" ? "Buyer" : user.role === "seller" ? "Seller" : "Admin"}
          {user.location ? ` · ${user.location}` : ""}
        </Text>
      </Card>

      <View style={{ flexDirection: "row", gap: 8 }}>
        <Chip label="My bids" active={section === "bids"} onPress={() => setSection("bids")} />
        <Chip label="Saved" active={section === "saved"} onPress={() => setSection("saved")} />
        {user.role !== "buyer" ? (
          <Chip label="My listings" active={section === "listings"} onPress={() => setSection("listings")} />
        ) : null}
      </View>

      {loading ? (
        <View style={{ height: 200 }}>
          <Loading />
        </View>
      ) : error || !data ? (
        <ErrorView message={error ?? "Couldn't load"} onRetry={retry} />
      ) : section === "bids" ? (
        data.bids.length ? (
          data.bids.map((b) => (
            <ListingCard
              key={b.auction.id}
              listing={{ ...b.listing, auction_id: b.auction.id }}
              footer={
                <View style={styles.footer}>
                  <Text style={ui.muted}>Your top bid {formatPrice(b.my_max_bid)}</Text>
                  <Text style={{ color: OUTCOME[b.outcome].color, fontWeight: "800" }}>{OUTCOME[b.outcome].label}</Text>
                </View>
              }
            />
          ))
        ) : (
          <Empty title="No bids yet" body="Find a live auction and place your first bid." />
        )
      ) : section === "saved" ? (
        data.saved.length ? (
          data.saved.map((l) => <ListingCard key={l.id} listing={l} />)
        ) : (
          <Empty title="Nothing saved" body="Tap the heart on a car to keep it here." />
        )
      ) : data.listings.length ? (
        data.listings.map((l) => <ListingCard key={l.id} listing={l} />)
      ) : (
        <Empty title="No listings" body="Sell a car from the CarVypaar website." />
      )}

      <Button
        title="Sell a car on the website"
        variant="secondary"
        onPress={() => void WebBrowser.openBrowserAsync(`${WEB_URL}/sell`)}
        style={{ marginTop: 10 }}
      />
      <Button
        title="Sign out"
        variant="ghost"
        loading={signingOut}
        onPress={async () => {
          setSigningOut(true);
          try {
            await logout();
          } finally {
            setSigningOut(false);
          }
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  footer: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: "row",
    justifyContent: "space-between",
  },
});
