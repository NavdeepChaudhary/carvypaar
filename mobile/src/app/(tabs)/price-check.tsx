import { useRef, useState, type ComponentRef } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";

import { RATING_LABELS } from "@/components/ListingCard";
import { Button, Card, Chip, Field, styles as ui } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { BODY_OPTIONS, CONDITION_OPTIONS, FUEL_OPTIONS, TRANSMISSION_OPTIONS, type Option } from "@/lib/constants";
import { priceApi } from "@/lib/endpoints";
import { formatPrice, formatPriceShort } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { BodyType, CarCondition, FuelType, PricePrediction, Transmission } from "@/lib/types";

interface Form {
  make: string;
  model: string;
  year: string;
  mileage: string;
  location: string;
  asking_price: string;
  fuel_type?: FuelType;
  transmission?: Transmission;
  body_type?: BodyType;
  condition?: CarCondition;
}

const EMPTY: Form = { make: "", model: "", year: "", mileage: "", location: "", asking_price: "" };
const CONFIDENCE = { high: "High confidence", medium: "Medium confidence", low: "Low confidence" } as const;

function validate(f: Form): string | null {
  const maxYear = new Date().getFullYear() + 1;
  if (!f.make.trim() || !f.model.trim()) return "Enter the make and model.";
  const y = Number(f.year);
  if (!Number.isInteger(y) || y < 1990 || y > maxYear) return `Enter a year between 1990 and ${maxYear}.`;
  const km = Number(f.mileage);
  if (f.mileage === "" || !Number.isInteger(km) || km < 0 || km > 2_000_000) return "Enter the kilometres driven.";
  if (!f.fuel_type || !f.transmission || !f.body_type || !f.condition) return "Pick fuel, gearbox, body type and condition.";
  if (f.location.trim().length < 2) return "Enter the city.";
  if (f.asking_price && !(Number(f.asking_price) > 0)) return "Enter a valid asking price, or leave it empty.";
  return null;
}

export default function PriceCheck() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PricePrediction | null>(null);
  const [loading, setLoading] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const resultY = useRef(0);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    const problem = validate(form);
    setError(problem);
    if (problem) return;
    setLoading(true);
    try {
      // The API normalises typed names ("XUV 700", "Maruti"), so free text is fine.
      const res = await priceApi.predict({
        make: form.make.trim(),
        model: form.model.trim(),
        year: Number(form.year),
        mileage: Number(form.mileage),
        fuel_type: form.fuel_type!,
        transmission: form.transmission!,
        body_type: form.body_type!,
        condition: form.condition!,
        location: form.location.trim(),
        asking_price: form.asking_price ? Math.round(Number(form.asking_price)) : undefined,
      });
      setResult(res);
      setTimeout(() => scroll.current?.scrollTo({ y: resultY.current, animated: true }), 50);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't estimate this car.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.kicker}>AI PRICE PREDICTOR</Text>
        <Text style={styles.h1}>What's my car worth?</Text>
        <Text style={ui.muted}>Tell us about the car and we'll estimate a fair market price.</Text>

        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Field label="Make" value={form.make} onChangeText={(v) => set("make", v)} placeholder="Hyundai" autoCapitalize="words" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Model" value={form.model} onChangeText={(v) => set("model", v)} placeholder="Creta" autoCapitalize="words" />
          </View>
        </View>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Field label="Year" value={form.year} onChangeText={(v) => set("year", v.replace(/\D/g, ""))} placeholder="2021" keyboardType="number-pad" maxLength={4} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Km driven" value={form.mileage} onChangeText={(v) => set("mileage", v.replace(/\D/g, ""))} placeholder="35000" keyboardType="number-pad" />
          </View>
        </View>
        <Field label="City" value={form.location} onChangeText={(v) => set("location", v)} placeholder="Pune" autoCapitalize="words" />

        <Picker label="Fuel" options={FUEL_OPTIONS} value={form.fuel_type} onChange={(v) => set("fuel_type", v)} />
        <Picker label="Gearbox" options={TRANSMISSION_OPTIONS} value={form.transmission} onChange={(v) => set("transmission", v)} />
        <Picker label="Body type" options={BODY_OPTIONS} value={form.body_type} onChange={(v) => set("body_type", v)} />
        <Picker label="Condition" options={CONDITION_OPTIONS} value={form.condition} onChange={(v) => set("condition", v)} />

        <Field
          label="Asking price (optional, ₹)"
          value={form.asking_price}
          onChangeText={(v) => set("asking_price", v.replace(/\D/g, ""))}
          placeholder="To see if it's a good deal"
          keyboardType="number-pad"
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title="Estimate price" onPress={submit} loading={loading} style={{ marginTop: 6 }} />

        {result ? (
          <View onLayout={(e) => (resultY.current = e.nativeEvent.layout.y)}>
            <Result result={result} />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Picker<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Option<T>[];
  value?: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={ui.label}>{label}</Text>
      <View style={styles.wrap}>
        {options.map((o) => (
          <Chip key={o.value} label={o.label} active={value === o.value} onPress={() => onChange(o.value)} />
        ))}
      </View>
    </View>
  );
}

function Result({ result }: { result: PricePrediction }) {
  const deal = result.deal ? RATING_LABELS[result.deal.rating] : null;
  return (
    <Card style={{ marginTop: 20, gap: 10 }}>
      <Text style={ui.label}>Estimated price</Text>
      <Text style={styles.estimate}>{formatPrice(result.estimated_price)}</Text>
      <Text style={ui.muted}>
        Likely range {formatPrice(result.low)} – {formatPrice(result.high)} · {CONFIDENCE[result.confidence]}
      </Text>
      {result.deal && deal ? (
        <View style={[styles.deal, { backgroundColor: deal.color }]}>
          <Text style={{ color: deal.text, fontWeight: "800" }}>
            {deal.label}: asking {formatPrice(result.deal.asking_price)} is {Math.abs(Math.round(result.deal.delta_pct))}%{" "}
            {result.deal.delta < 0 ? "below" : "above"} the estimate
          </Text>
        </View>
      ) : null}
      {result.factors.length ? (
        <View style={{ gap: 6, marginTop: 4 }}>
          <Text style={ui.title}>What moved the price</Text>
          {result.factors.slice(0, 6).map((f) => (
            <View key={f.key} style={styles.factor}>
              <Text style={[ui.text, { flex: 1 }]}>
                {f.label}: <Text style={{ color: colors.muted }}>{f.value}</Text>
              </Text>
              <Text style={{ color: f.direction === "up" ? colors.success : colors.danger, fontWeight: "700" }}>
                {f.direction === "up" ? "+" : "−"}{formatPriceShort(Math.abs(f.impact))}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {result.unseen.length ? (
        <Text style={ui.muted}>Rarely seen in our data: {result.unseen.join(", ")}. Treat the estimate as rough.</Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48, gap: 14 },
  kicker: { color: colors.neon, fontWeight: "800", letterSpacing: 2, fontSize: 12 },
  h1: { color: colors.text, fontSize: 28, fontWeight: "800" },
  row: { flexDirection: "row", gap: 10 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  error: { color: colors.danger, fontWeight: "600" },
  estimate: { color: colors.accent, fontSize: 34, fontWeight: "900" },
  deal: { borderRadius: 12, padding: 12 },
  factor: { flexDirection: "row", alignItems: "center", gap: 10 },
});
