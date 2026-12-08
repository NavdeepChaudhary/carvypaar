import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ListingCard } from "@/components/ListingCard";
import { Button, Card, ErrorView, Loading, SectionTitle, styles as ui } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useAsync } from "@/hooks/useAsync";
import { auctionsApi, listingsApi, statsApi } from "@/lib/endpoints";
import { formatNumber } from "@/lib/format";
import { colors } from "@/lib/theme";

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const { data, error, loading, refreshing, refresh, retry } = useAsync(async () => {
    const [stats, latest, live] = await Promise.all([
      statsApi.public().catch(() => null),
      listingsApi.search({ page: 1, page_size: 6, sort: "newest" }),
      auctionsApi.list("live", 1, 5),
    ]);
    return { stats, latest: latest.items, live: live.items };
  });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
      >
        <Image
          source={require("../../../assets/logo-dark.png")}
          style={styles.logo}
          contentFit="contain"
          accessibilityLabel="CarVypaar"
        />
        <Text style={styles.hero}>Buy, sell and bid on cars, live.</Text>
        <Text style={ui.muted}>
          {user ? `Welcome back, ${user.full_name.split(" ")[0]}.` : "Verified listings, real-time auctions and an AI price check."}
        </Text>

        <View style={styles.actions}>
          <Button title="Browse cars" onPress={() => router.push("/cars")} style={{ flex: 1 }} />
          <Button title="Live auctions" variant="secondary" onPress={() => router.push("/auctions")} style={{ flex: 1 }} />
        </View>

        {loading ? (
          <View style={{ height: 240 }}>
            <Loading label="Loading the latest cars…" />
          </View>
        ) : error || !data ? (
          <ErrorView message={error ?? "Couldn't load"} onRetry={retry} />
        ) : (
          <>
            {data.stats ? (
              <View style={styles.stats}>
                <Stat label="Cars for sale" value={data.stats.active_listings} />
                <Stat label="Live auctions" value={data.stats.live_auctions} />
                <Stat label="Members" value={data.stats.members} />
              </View>
            ) : null}

            {data.live.length > 0 ? (
              <View style={styles.section}>
                <SectionTitle>Live now</SectionTitle>
                <View style={{ gap: 14 }}>
                  {data.live.map((a) => (
                    <ListingCard key={a.auction.id} listing={{ ...a.listing, auction_id: a.auction.id }} />
                  ))}
                </View>
              </View>
            ) : null}

            <View style={styles.section}>
              <SectionTitle>Just listed</SectionTitle>
              <View style={{ gap: 14 }}>
                {data.latest.map((l) => (
                  <ListingCard key={l.id} listing={l} />
                ))}
              </View>
            </View>

            <Card style={{ marginTop: 24, gap: 8 }}>
              <Text style={ui.title}>What's my car worth?</Text>
              <Text style={ui.muted}>Our AI estimates a fair price from thousands of real listings.</Text>
              <Button title="Check a price" onPress={() => router.push("/price-check")} style={{ marginTop: 6 }} />
            </Card>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{formatNumber(value)}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40, gap: 8 },
  logo: { width: 200, height: 42, marginBottom: 12 },
  hero: { color: colors.text, fontSize: 28, fontWeight: "800", lineHeight: 34 },
  actions: { flexDirection: "row", gap: 10, marginTop: 14 },
  stats: { flexDirection: "row", gap: 10, marginTop: 18 },
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  statValue: { color: colors.accent, fontSize: 20, fontWeight: "800" },
  statLabel: { color: colors.muted, fontSize: 12, marginTop: 2 },
  section: { marginTop: 24 },
});
