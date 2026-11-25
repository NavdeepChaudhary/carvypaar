import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { ListingCard } from "@/components/ListingCard";
import { Chip, Empty, ErrorView, Loading, styles as ui } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { BODY_OPTIONS, FUEL_OPTIONS, SORT_OPTIONS } from "@/lib/constants";
import { listingsApi, type Query } from "@/lib/endpoints";
import { formatNumber } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { BodyType, FuelType, ListingCard as Listing } from "@/lib/types";

const PAGE_SIZE = 12;

export default function BuyCars() {
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [sort, setSort] = useState("newest");
  const [fuel, setFuel] = useState<FuelType | undefined>();
  const [body, setBody] = useState<BodyType | undefined>();

  const [items, setItems] = useState<Listing[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(
    async (nextPage: number, mode: "replace" | "append" | "refresh") => {
      controller.current?.abort();
      const ctrl = new AbortController();
      controller.current = ctrl;
      if (mode === "replace") setLoading(true);
      if (mode === "append") setLoadingMore(true);
      if (mode === "refresh") setRefreshing(true);
      const params: Query = { q: submitted, sort, fuel_type: fuel, body_type: body, page: nextPage, page_size: PAGE_SIZE };
      try {
        const res = await listingsApi.search(params, ctrl.signal);
        if (ctrl.signal.aborted) return;
        setItems((cur) => (mode === "append" ? [...cur, ...res.items.filter((i) => !cur.some((c) => c.id === i.id))] : res.items));
        setTotal(res.total);
        setPage(res.page);
        setPages(res.pages);
        setError(null);
      } catch (err) {
        if (ctrl.signal.aborted) return;
        setError(err instanceof ApiError ? err.message : "Couldn't load cars.");
      } finally {
        if (!ctrl.signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [submitted, sort, fuel, body],
  );

  useEffect(() => {
    void load(1, "replace");
    return () => controller.current?.abort();
  }, [load]);

  const header = (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={() => setSubmitted(query.trim())}
        placeholder="Search make, model or keyword"
        placeholderTextColor={colors.muted}
        returnKeyType="search"
        accessibilityLabel="Search cars"
        style={ui.input}
      />
      <ChipRow>
        {SORT_OPTIONS.map((o) => (
          <Chip key={o.value} label={o.label} active={sort === o.value} onPress={() => setSort(o.value)} />
        ))}
      </ChipRow>
      <ChipRow>
        <Chip label="Any fuel" active={!fuel} onPress={() => setFuel(undefined)} />
        {FUEL_OPTIONS.map((o) => (
          <Chip key={o.value} label={o.label} active={fuel === o.value} onPress={() => setFuel(o.value)} />
        ))}
      </ChipRow>
      <ChipRow>
        <Chip label="Any body" active={!body} onPress={() => setBody(undefined)} />
        {BODY_OPTIONS.map((o) => (
          <Chip key={o.value} label={o.label} active={body === o.value} onPress={() => setBody(o.value)} />
        ))}
      </ChipRow>
      {!loading && !error ? (
        <Text style={ui.muted}>
          {formatNumber(total)} {total === 1 ? "car" : "cars"}
        </Text>
      ) : null}
    </View>
  );

  return (
    <FlatList
      data={loading || error ? [] : items}
      keyExtractor={(l) => String(l.id)}
      renderItem={({ item }) => <ListingCard listing={item} />}
      ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
      ListHeaderComponent={header}
      ListEmptyComponent={
        loading ? (
          <View style={{ height: 300 }}>
            <Loading />
          </View>
        ) : error ? (
          <ErrorView message={error} onRetry={() => load(1, "replace")} />
        ) : (
          <Empty title="No cars match" body="Try a different search or clear the filters." />
        )
      }
      ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.accent} style={{ margin: 20 }} /> : undefined}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (!loading && !loadingMore && page < pages) void load(page + 1, "append");
      }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(1, "refresh")} tintColor={colors.accent} />}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    />
  );
}

function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40 },
});
