import { useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";

import { ListingCard } from "@/components/ListingCard";
import { Chip, Empty, ErrorView, Loading } from "@/components/ui";
import { useAsync } from "@/hooks/useAsync";
import { useCountdown } from "@/hooks/useCountdown";
import { auctionsApi, type AuctionTab } from "@/lib/endpoints";
import { formatCountdown, formatPrice, parseUtc } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { AuctionState } from "@/lib/types";

const TABS: { value: AuctionTab; label: string }[] = [
  { value: "live", label: "Live now" },
  { value: "upcoming", label: "Upcoming" },
  { value: "ended", label: "Ended" },
];

export default function Auctions() {
  const [tab, setTab] = useState<AuctionTab>("live");
  const { data, error, loading, refreshing, refresh, retry } = useAsync(() => auctionsApi.list(tab, 1, 30), [tab]);

  return (
    <FlatList
      data={loading || error ? [] : (data?.items ?? [])}
      keyExtractor={(a) => String(a.auction.id)}
      renderItem={({ item }) => (
        <ListingCard
          listing={{ ...item.listing, auction_id: item.auction.id }}
          footer={<AuctionFooter auction={item.auction} />}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
      ListHeaderComponent={
        <View style={styles.tabs}>
          {TABS.map((t) => (
            <Chip key={t.value} label={t.label} active={tab === t.value} onPress={() => setTab(t.value)} />
          ))}
        </View>
      }
      ListEmptyComponent={
        loading ? (
          <View style={{ height: 300 }}>
            <Loading />
          </View>
        ) : error ? (
          <ErrorView message={error} onRetry={retry} />
        ) : (
          <Empty
            title={tab === "live" ? "No live auctions right now" : tab === "upcoming" ? "Nothing scheduled yet" : "No finished auctions"}
            body="Pull down to refresh."
          />
        )
      }
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
    />
  );
}

function AuctionFooter({ auction }: { auction: AuctionState }) {
  const offset = parseUtc(auction.server_time) - Date.now();
  const target = parseUtc(auction.status === "scheduled" ? auction.start_time : auction.end_time);
  const left = useCountdown(target, offset);
  const price = auction.final_price ?? auction.current_price ?? auction.starting_price;
  const label =
    auction.status === "live"
      ? `Ends in ${formatCountdown(left.totalMs)}`
      : auction.status === "scheduled"
        ? `Starts in ${formatCountdown(left.totalMs)}`
        : auction.status === "cancelled"
          ? "Cancelled"
          : "Ended";
  return (
    <View style={styles.footer}>
      <View>
        <Text style={styles.small}>{auction.current_price || auction.final_price ? "Current bid" : "Starting at"}</Text>
        <Text style={styles.bid}>{formatPrice(price)}</Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={[styles.small, auction.status === "live" && { color: colors.accent, fontWeight: "700" }]}>{label}</Text>
        <Text style={styles.small}>
          {auction.bid_count} {auction.bid_count === 1 ? "bid" : "bids"}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: "row", gap: 8, marginBottom: 14 },
  footer: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  small: { color: colors.muted, fontSize: 12 },
  bid: { color: colors.text, fontSize: 16, fontWeight: "800" },
});
