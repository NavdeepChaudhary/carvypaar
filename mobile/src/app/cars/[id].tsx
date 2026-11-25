import { Image } from "expo-image";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { CarImage, RATING_LABELS } from "@/components/ListingCard";
import { Button, Card, ErrorView, Field, Loading, styles as ui } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useAsync } from "@/hooks/useAsync";
import { ApiError } from "@/lib/api";
import { BODY_OPTIONS, CONDITION_OPTIONS, FUEL_OPTIONS, TRANSMISSION_OPTIONS, labelFor } from "@/lib/constants";
import { listingsApi } from "@/lib/endpoints";
import { formatKm, formatPrice, timeAgo } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { ListingDetail } from "@/lib/types";

export default function CarDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const listingId = Number(id);
  const { data, setData, error, loading, retry } = useAsync(() => listingsApi.get(listingId), [listingId]);

  // Opening the screen counts as a view once per device; the API ignores repeats.
  const loaded = data?.id === listingId;
  useEffect(() => {
    if (!loaded) return;
    listingsApi
      .recordView(listingId)
      .then(({ views_count }) => setData((c) => (c && c.id === listingId ? { ...c, views_count } : c)))
      .catch(() => undefined); // a missed view count must never break the screen
  }, [loaded, listingId, setData]);

  if (loading) return <Loading />;
  if (error || !data) return <ErrorView message={error ?? "Car not found"} onRetry={retry} />;
  return <Detail listing={data} onChange={setData} />;
}

function Detail({ listing, onChange }: { listing: ListingDetail; onChange: (l: ListingDetail) => void }) {
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [offer, setOffer] = useState("");
  const [offerMessage, setOfferMessage] = useState("");
  const [offerState, setOfferState] = useState<{ busy?: boolean; error?: string; sent?: boolean }>({});
  const rating = listing.price_rating ? RATING_LABELS[listing.price_rating] : null;
  const insight = listing.price_insight;

  const toggleSave = async () => {
    if (!user) return router.push("/sign-in");
    setSaving(true);
    try {
      if (listing.is_favorite) await listingsApi.unfavorite(listing.id);
      else await listingsApi.favorite(listing.id);
      onChange({ ...listing, is_favorite: !listing.is_favorite });
    } catch {
      // Leave the button as it was.
    } finally {
      setSaving(false);
    }
  };

  const sendOffer = async () => {
    const amount = Number(offer);
    if (!(amount > 0)) return setOfferState({ error: "Enter an amount in rupees." });
    setOfferState({ busy: true });
    try {
      await listingsApi.makeOffer(listing.id, amount, offerMessage.trim() || undefined);
      setOfferState({ sent: true });
    } catch (err) {
      setOfferState({ error: err instanceof ApiError ? err.message : "Couldn't send the offer." });
    }
  };

  const specs: [string, string][] = [
    ["Year", String(listing.year)],
    ["Driven", formatKm(listing.mileage)],
    ["Fuel", labelFor(FUEL_OPTIONS, listing.fuel_type)],
    ["Gearbox", labelFor(TRANSMISSION_OPTIONS, listing.transmission)],
    ["Body", labelFor(BODY_OPTIONS, listing.body_type)],
    ["Condition", labelFor(CONDITION_OPTIONS, listing.condition)],
    ["Colour", listing.color],
    ["Location", listing.location],
  ];

  return (
    <>
      <Stack.Screen options={{ title: listing.make + " " + listing.model }} />
      <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>
        {listing.images.length ? (
          <FlatList
            data={listing.images}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(img) => String(img.id)}
            renderItem={({ item }) => (
              <Image source={{ uri: item.url }} style={{ width, height: width * 0.66 }} contentFit="cover" />
            )}
          />
        ) : (
          <CarImage uri={listing.cover_image} height={width * 0.66} />
        )}

        <View style={styles.body}>
          <Text style={styles.title}>{listing.title}</Text>
          <Text style={styles.price}>{formatPrice(listing.price)}</Text>
          {rating ? (
            <View style={[styles.badge, { backgroundColor: rating.color }]}>
              <Text style={{ color: rating.text, fontWeight: "800" }}>{rating.label}</Text>
            </View>
          ) : null}
          <Text style={ui.muted}>
            Listed {timeAgo(listing.created_at)} · {listing.views_count} views
          </Text>

          {listing.auction_id ? (
            <Button title="Go to the live auction" onPress={() => router.push(`/auctions/${listing.auction_id}`)} />
          ) : null}
          {!listing.is_owner ? (
            <Button
              title={listing.is_favorite ? "Saved ♥" : "Save this car"}
              variant="secondary"
              loading={saving}
              onPress={toggleSave}
            />
          ) : null}

          <Card style={styles.specs}>
            {specs.map(([k, v]) => (
              <View key={k} style={styles.spec}>
                <Text style={ui.muted}>{k}</Text>
                <Text style={[ui.text, { fontWeight: "700" }]}>{v}</Text>
              </View>
            ))}
          </Card>

          {insight ? (
            <Card style={{ gap: 4 }}>
              <Text style={ui.label}>AI estimate</Text>
              <Text style={[ui.title, { color: colors.accent }]}>{formatPrice(insight.estimated_price)}</Text>
              <Text style={ui.muted}>
                Fair range {formatPrice(insight.low)} – {formatPrice(insight.high)}
              </Text>
            </Card>
          ) : null}

          {listing.description ? (
            <View style={{ gap: 6 }}>
              <Text style={ui.title}>About this car</Text>
              <Text style={ui.text}>{listing.description}</Text>
            </View>
          ) : null}

          {listing.features.length ? (
            <View style={{ gap: 6 }}>
              <Text style={ui.title}>Features</Text>
              <Text style={ui.text}>{listing.features.join(" · ")}</Text>
            </View>
          ) : null}

          <Card style={{ gap: 2 }}>
            <Text style={ui.label}>Seller</Text>
            <Text style={ui.title}>{listing.seller.full_name}</Text>
            {listing.seller.location ? <Text style={ui.muted}>{listing.seller.location}</Text> : null}
          </Card>

          {listing.listing_type === "sale" && listing.status === "active" && !listing.is_owner ? (
            <Card style={{ gap: 10 }}>
              <Text style={ui.title}>Make an offer</Text>
              {!user ? (
                <Button title="Sign in to make an offer" onPress={() => router.push("/sign-in")} />
              ) : offerState.sent ? (
                <Text style={{ color: colors.success, fontWeight: "700" }}>
                  Offer sent. The seller will reply in your CarVypaar inbox.
                </Text>
              ) : (
                <>
                  <Field label="Your offer (₹)" value={offer} onChangeText={(v) => setOffer(v.replace(/\D/g, ""))} keyboardType="number-pad" placeholder={String(Math.round(listing.price * 0.95))} />
                  <Field label="Message (optional)" value={offerMessage} onChangeText={setOfferMessage} placeholder="Can I see it this weekend?" />
                  {offerState.error ? <Text style={{ color: colors.danger }}>{offerState.error}</Text> : null}
                  <Button title="Send offer" onPress={sendOffer} loading={offerState.busy} />
                </>
              )}
            </Card>
          ) : null}
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 14 },
  title: { color: colors.text, fontSize: 24, fontWeight: "800" },
  price: { color: colors.accent, fontSize: 26, fontWeight: "900" },
  badge: { alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  specs: { flexDirection: "row", flexWrap: "wrap", rowGap: 14 },
  spec: { width: "50%", gap: 2 },
});
