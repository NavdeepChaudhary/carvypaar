"use client";

import { Camera, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api";
import { carPhotoApi, type CarPhotoResult } from "@/lib/carPhoto";
import { formatPrice } from "@/lib/format";
import { priceApi } from "@/lib/price";
import { readPlate } from "@/lib/rto";
import type { QuickPrice, Transmission } from "@/lib/types";

/** What the form did with a reading: the fields it filled, and the gearbox if the RC settles it. */
export interface PhotoFilled {
  filled: string[];
  transmission: Transmission | null;
}

const NAMES: Record<string, string> = {
  plate: "car number", color: "colour", fuel_type: "fuel", body_type: "body type", registration_date: "registration date",
  owner_number: "owner number", engine_cc: "engine size", valid_until: "validity date",
};
const GEARBOX: Record<Transmission, string> = { manual: "a manual", automatic: "an automatic", semi_automatic: "a semi-automatic" };

function Side({ label, hint, file, disabled, onPick }: {
  label: string; hint: string; file: File | null; disabled: boolean; onPick: (file: File | null) => void;
}) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) return setUrl("");
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return (
    <div className="relative min-w-0">
      <label
        className={`flex h-32 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 px-2 text-center focus-within:ring-2 focus-within:ring-accent ${file ? "border-accent" : "border-dashed border-line hover:border-accent"}`}
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local preview, never uploaded for display
          <img src={url} alt={`${label} preview`} className="h-full w-full object-contain" />
        ) : (
          <>
            <Camera className="h-5 w-5 text-muted" aria-hidden />
            <span className="mt-1.5 text-sm font-semibold">{label}</span>
            <span className="text-xs text-muted">{hint}</span>
          </>
        )}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={disabled}
          aria-label={label}
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = ""; // the same photo can be chosen again
            if (picked) onPick(picked);
          }}
        />
      </label>
      {file && !disabled && (
        <button
          type="button"
          onClick={() => onPick(null)}
          aria-label={`Remove ${label}`}
          className="absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

/**
 * "Fill from your RC": reads the front and back of an RC (or one photo of the car), lets the form
 * fill itself with `onRead`, and shows a first AI price. Hidden unless the API has it switched on.
 */
export function PhotoReader({ onRead }: { onRead: (result: CarPhotoResult) => PhotoFilled }) {
  const [enabled, setEnabled] = useState(false);
  const [front, setFront] = useState<File | null>(null);
  const [back, setBack] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [price, setPrice] = useState<QuickPrice | null>(null);

  useEffect(() => {
    carPhotoApi.status().then((s) => setEnabled(s.enabled)).catch(() => undefined);
  }, []);

  const read = async () => {
    const [first, second] = [front ?? back, front ? back : null];
    if (!first) return;
    setBusy(true);
    setPrice(null);
    setMessage("Reading the photos. This can take up to a minute.");
    try {
      const r = await carPhotoApi.read(first, second);
      const { filled, transmission } = onRead(r);
      const unclear = r.unclear.map((k) => NAMES[k] ?? k);
      if (r.image_type === "other") setMessage("We couldn't see an RC or a car in these photos. Try clearer ones.");
      else if (filled.length === 0) setMessage("Nothing new to fill in from these photos. Try clearer ones, or type the details.");
      else setMessage(`Filled in: ${filled.join(", ")}. Please check them, because a photo can be misread.${unclear.length ? ` Hard to read: ${unclear.join(", ")}.` : ""}`);
      if (r.image_type === "rc" && r.make && r.model && r.fuel_type && r.year && r.year >= 1990) {
        priceApi
          .quick({
            make: r.make, model: r.model, year: r.year, fuel_type: r.fuel_type, transmission, body_type: r.body_type,
            location: (r.plate && readPlate(r.plate)?.city) || null,
          })
          .then(setPrice)
          .catch(() => undefined); // the form's own price suggestion still works
      }
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "We couldn't read these photos. Please fill in the details yourself.");
    } finally {
      setBusy(false);
    }
  };

  if (!enabled) return null;
  return (
    <div className="rounded-xl border border-line bg-elevated/60 p-4">
      <p className="text-sm font-bold">Fill in from your RC</p>
      <p className="mt-0.5 text-xs text-muted">
        Add clear photos of both sides. An AI service (Anthropic) reads them. CarVypaar doesn&apos;t save them or add them to
        your listing, and doesn&apos;t ask for the owner&apos;s name or address. No RC with you? A photo of the car with its
        number plate also works.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Side label="RC front" hint="or a photo of the car" file={front} disabled={busy} onPick={setFront} />
        <Side label="RC back" hint="if it has one" file={back} disabled={busy} onPick={setBack} />
      </div>
      <Button type="button" variant="outline" className="mt-3 w-full sm:w-auto" loading={busy} disabled={!front && !back} onClick={() => void read()}>
        {busy ? "Reading" : "Read and fill the form"}
      </Button>
      <p role="status" className="mt-2 text-sm empty:hidden">{message}</p>
      {price && (
        <div className="mt-3 border-t border-line pt-3" aria-live="polite">
          <p className="flex items-center gap-1.5 text-sm font-bold"><Sparkles className="h-4 w-4 text-neon" aria-hidden /> First AI price</p>
          <p className="mt-1 font-display text-2xl font-bold">{formatPrice(price.estimated_price)}</p>
          <p className="text-sm text-muted">Likely between {formatPrice(price.low)} and {formatPrice(price.high)}</p>
          <p className="mt-1 text-xs text-muted">
            This assumes about {price.assumed_mileage.toLocaleString("en-IN")} km, good condition
            {price.assumed_transmission ? ` and ${GEARBOX[price.assumed_transmission]} gearbox` : ""}. Enter the real details below
            for a closer price.
          </p>
        </div>
      )}
    </div>
  );
}
