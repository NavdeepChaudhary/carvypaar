import { Image } from "expo-image";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";

import { CarImage } from "@/components/ListingCard";
import { Button, Card, Chip, ErrorView, Loading, styles as ui } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useAsync } from "@/hooks/useAsync";
import { useCountdown } from "@/hooks/useCountdown";
import { useLiveAuction } from "@/hooks/useLiveAuction";
import { FUEL_OPTIONS, TRANSMISSION_OPTIONS, labelFor } from "@/lib/constants";
import { auctionsApi } from "@/lib/endpoints";
import { formatCountdown, formatKm, formatPrice, parseUtc, timeAgo } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { AuctionDetail } from "@/lib/types";

export default function AuctionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const auctionId = Number(id);
  const { user } = useAuth();
  // Reload when the signed-in user changes: is_seller and my_max_bid depend on who's looking.
  const { data, error, loading, retry } = useAsync(() => auctionsApi.get(auctionId), [auctionId, user?.id]);

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorView message={error ?? "Auction not found"} onRetry={retry} />;
  return <LiveAuction key={`${data.auction.id}-${user?.id ?? "anon"}`} initial={data} />;
}

function LiveAuction({ initial }: { initial: AuctionDetail }) {
  const { width } = useWindowDimensions();
  const router = useRouter();
  const { user } = useAuth();
  const { auction, bids, clockOffset, extendedAt, myMaxBid, connection, placeBid } = useLiveAuction(initial);
  const car = initial.listing;
  const live = auction.status === "live";
  const upcoming = auction.status === "scheduled";
  const ended = auction.status === "ended" || auction.status === "cancelled";
  const leading = !!user && auction.leading_bidder_id === user.id;
  const iWon = !!user && auction.winner_id === user.id;

  const left = useCountdown(parseUtc(upcoming ? auction.start_time : auction.end_time), clockOffset);

  const [amount, setAmount] = useState(String(auction.min_next_bid));
  const [bidding, setBidding] = useState(false);
  const [bidError, setBidError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Keep the field at or above the minimum as other people bid.
  useEffect(() => {
    setAmount((a) => (Number(a) < auction.min_next_bid ? String(auction.min_next_bid) : a));
  }, [auction.min_next_bid]);

  useEffect(() => {
    if (!extendedAt) return;
    setNotice("A late bid extended the auction.");
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [extendedAt]);

  const quick = [0, 1, 4].map((k) => auction.min_next_bid + k * auction.bid_increment);

  const submit = (value: number) => {
    setBidError(null);
    if (!Number.isFinite(value) || value < auction.min_next_bid) {
      setBidError(`Minimum bid is ${formatPrice(auction.min_next_bid)}`);
      return;
    }
    Alert.alert("Place this bid?", `${formatPrice(value)} on ${car.title}. Bids can't be withdrawn.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Place bid",
        onPress: async () => {
          setBidding(true);
          try {
            await placeBid(value);
            setNotice(`Bid of ${formatPrice(value)} placed. You're in the lead!`);
          } catch (err) {
            setBidError(err instanceof Error ? err.message : "Bid failed");
          } finally {
            setBidding(false);
          }
        },
      },
    ]);
  };

  const price = auction.final_price ?? auction.current_price ?? auction.starting_price;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: live ? "● Live auction" : upcoming ? "Upcoming auction" : "Auction" }} />
      <ScrollView contentContainerStyle={{ paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        {car.images.length ? (
          <FlatList
            data={car.images}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(img) => String(img.id)}
            renderItem={({ item }) => <Image source={{ uri: item.url }} style={{ width, height: width * 0.6 }} contentFit="cover" />}
          />
        ) : (
          <CarImage uri={car.cover_image} height={width * 0.6} />
        )}

        <View style={styles.body}>
          <View style={styles.rowBetween}>
            <Text style={[styles.conn, { color: connection === "open" ? colors.success : colors.warning }]} accessibilityRole="text">
              {connection === "open" ? "● Live updates on" : connection === "closed" ? "Live updates unavailable" : "Reconnecting…"}
            </Text>
            <Text style={ui.muted}>{initial.watchers} watching</Text>
          </View>

          <Text style={styles.title}>{car.title}</Text>
          <Text style={ui.muted}>
            {car.year} · {formatKm(car.mileage)} · {labelFor(FUEL_OPTIONS, car.fuel_type)} ·{" "}
            {labelFor(TRANSMISSION_OPTIONS, car.transmission)} · {car.location}
          </Text>

          {ended ? (
            <Card style={[{ gap: 4 }, iWon && { borderColor: colors.success }]}>
              <Text style={ui.title}>
                {auction.status === "cancelled"
                  ? "Auction cancelled"
                  : iWon
                    ? "🏆 You won!"
                    : auction.winner_id
                      ? `Sold for ${formatPrice(auction.final_price ?? 0)}`
                      : "Ended without a sale"}
              </Text>
              <Text style={ui.muted}>
                {iWon
                  ? "The seller will contact you to arrange payment and handover."
                  : auction.status === "ended" && !auction.winner_id
                    ? auction.bid_count
                      ? "The reserve price wasn't met."
                      : "No bids were placed."
                    : ""}
              </Text>
            </Card>
          ) : null}

          <Card style={{ gap: 10 }}>
            <View style={styles.rowBetween}>
              <View>
                <Text style={ui.label}>{auction.bid_count ? (ended ? "Final bid" : "Current bid") : "Starting price"}</Text>
                <Text style={styles.price}>{formatPrice(price)}</Text>
              </View>
              {!ended ? (
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={ui.label}>{upcoming ? "Starts in" : "Ends in"}</Text>
                  <Text style={[styles.clock, live && left.totalMs < 60_000 && { color: colors.danger }]}>
                    {formatCountdown(left.totalMs)}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text style={ui.muted}>
              {auction.bid_count} {auction.bid_count === 1 ? "bid" : "bids"} · Increment {formatPrice(auction.bid_increment)}
              {auction.has_reserve ? (auction.reserve_met ? " · Reserve met" : " · Reserve not met yet") : " · No reserve"}
            </Text>

            {notice ? <Text style={{ color: colors.success, fontWeight: "700" }}>{notice}</Text> : null}

            {live && !initial.is_seller ? (
              !user ? (
                <Button title="Sign in to bid" onPress={() => router.push("/sign-in")} />
              ) : leading ? (
                <Text style={{ color: colors.success, fontWeight: "800" }}>You're the highest bidder.</Text>
              ) : (
                <View style={{ gap: 10 }}>
                  {myMaxBid !== null ? (
                    <Text style={{ color: colors.danger, fontWeight: "700" }}>
                      You've been outbid (your top bid {formatPrice(myMaxBid)}).
                    </Text>
                  ) : null}
                  <View style={styles.quick}>
                    {quick.map((q) => (
                      <Chip key={q} label={formatPrice(q)} active={Number(amount) === q} onPress={() => setAmount(String(q))} />
                    ))}
                  </View>
                  <Text style={ui.label}>Your bid (min {formatPrice(auction.min_next_bid)})</Text>
                  <TextInput
                    value={amount}
                    onChangeText={(v) => setAmount(v.replace(/\D/g, ""))}
                    keyboardType="number-pad"
                    accessibilityLabel="Bid amount in rupees"
                    style={ui.input}
                  />
                  {bidError ? <Text style={{ color: colors.danger }}>{bidError}</Text> : null}
                  <Button title={`Bid ${formatPrice(Number(amount) || 0)}`} loading={bidding} onPress={() => submit(Number(amount))} />
                </View>
              )
            ) : initial.is_seller && !ended ? (
              <Text style={ui.muted}>This is your auction. You can't bid on it.</Text>
            ) : null}
          </Card>

          <View style={{ gap: 8 }}>
            <Text style={ui.title}>Bid history</Text>
            {bids.length ? (
              bids.map((b, i) => (
                <View key={b.id} style={styles.bidRow}>
                  <Text style={[ui.text, i === 0 && { fontWeight: "800", color: colors.accent }]}>{formatPrice(b.amount)}</Text>
                  <Text style={ui.muted}>
                    {user && b.bidder.id === user.id ? "You" : b.bidder.display_name} · {timeAgo(b.created_at)}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={ui.muted}>No bids yet. Be the first!</Text>
            )}
          </View>

          <Button title="Full car details" variant="secondary" onPress={() => router.push(`/cars/${car.id}`)} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 14 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  conn: { fontWeight: "700", fontSize: 13 },
  title: { color: colors.text, fontSize: 22, fontWeight: "800" },
  price: { color: colors.accent, fontSize: 28, fontWeight: "900" },
  clock: { color: colors.text, fontSize: 22, fontWeight: "800", fontVariant: ["tabular-nums"] },
  quick: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  bidRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
});
