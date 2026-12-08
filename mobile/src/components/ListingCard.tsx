import type { ReactNode } from "react";
import { Image } from "expo-image";
import { Link } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { FUEL_OPTIONS, TRANSMISSION_OPTIONS, labelFor } from "@/lib/constants";
import { formatKm, formatPrice } from "@/lib/format";
import { colors, radius } from "@/lib/theme";
import type { ListingCard as Listing, PriceRating } from "@/lib/types";

export const RATING_LABELS: Record<PriceRating, { label: string; color: string; text: string }> = {
  great_deal: { label: "Great deal", color: colors.success, text: "#04261a" },
  fair: { label: "Fair price", color: colors.neon, text: "#06152e" },
  overpriced: { label: "Overpriced", color: colors.warning, text: "#2a1a00" },
};

export function CarImage({ uri, height = 190 }: { uri: string | null; height?: number }) {
  return uri ? (
    <Image source={{ uri }} style={{ width: "100%", height }} contentFit="cover" transition={150} />
  ) : (
    <View style={[styles.placeholder, { height }]}>
      <Text style={{ color: colors.muted }}>No photo yet</Text>
    </View>
  );
}

/** A car in a list: links to the auction if it has one, otherwise the listing. */
export function ListingCard({ listing, footer }: { listing: Listing; footer?: ReactNode }) {
  const href = listing.auction_id ? `/auctions/${listing.auction_id}` : `/cars/${listing.id}`;
  const rating = listing.price_rating ? RATING_LABELS[listing.price_rating] : null;
  return (
    <Link href={href as never} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${listing.title}, ${formatPrice(listing.price)}`}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
      >
        <CarImage uri={listing.cover_image} />
        {rating ? (
          <View style={[styles.badge, { backgroundColor: rating.color }]}>
            <Text style={[styles.badgeText, { color: rating.text }]}>{rating.label}</Text>
          </View>
        ) : null}
        {listing.listing_type === "auction" ? (
          <View style={[styles.badge, styles.auctionBadge]}>
            <Text style={[styles.badgeText, { color: colors.onAccent }]}>Auction</Text>
          </View>
        ) : null}
        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={1}>
            {listing.title}
          </Text>
          <Text style={styles.price}>{formatPrice(listing.price)}</Text>
          <Text style={styles.meta} numberOfLines={1}>
            {listing.year} · {formatKm(listing.mileage)} · {labelFor(FUEL_OPTIONS, listing.fuel_type)} ·{" "}
            {labelFor(TRANSMISSION_OPTIONS, listing.transmission)}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {listing.location}
          </Text>
          {footer}
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  placeholder: { width: "100%", alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceAlt },
  body: { padding: 14, gap: 4 },
  title: { color: colors.text, fontSize: 17, fontWeight: "700" },
  price: { color: colors.accent, fontSize: 18, fontWeight: "800" },
  meta: { color: colors.muted, fontSize: 13 },
  badge: { position: "absolute", top: 10, left: 10, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  auctionBadge: { left: undefined, right: 10, backgroundColor: colors.accent },
  badgeText: { fontSize: 12, fontWeight: "800" },
});
