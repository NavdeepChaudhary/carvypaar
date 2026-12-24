"use client";

import { MapPin } from "lucide-react";
import { useState } from "react";

import { Input } from "@/components/ui/Input";
import { cleanPlate, readPlate, type PlateInfo } from "@/lib/rto";

interface PlateFieldProps {
  /** Called whenever the RTO read from the number changes (null = not recognised). */
  onRead: (info: PlateInfo | null) => void;
  /** Adds "PB-65 Mohali registration" to the listing's features. */
  onAddToListing: (text: string) => void;
  features: string[];
}

/** Optional car number: fills in the city from its RTO code. The number itself isn't saved or sent. */
export function PlateField({ onRead, onAddToListing, features }: PlateFieldProps) {
  const [value, setValue] = useState("");
  const info = readPlate(value);
  const note = info && `${info.code}${info.city ? ` ${info.city}` : ""} registration`;
  const added = note !== null && features.some((f) => f.toLowerCase() === note.toLowerCase());

  return (
    <div>
      <Input
        label="Car number (optional)"
        value={value}
        placeholder="PB 65 AB 1234"
        maxLength={16}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        className="uppercase placeholder:normal-case"
        onChange={(e) => {
          const next = e.target.value;
          setValue(next);
          const read = readPlate(next);
          if (read?.code !== info?.code) onRead(read);
        }}
        hint="We use it only to find the RTO and city. It isn't saved or shown to buyers."
      />
      <div role="status">
        {info ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-elevated/60 px-4 py-3 text-sm">
            <p className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-ink" aria-hidden />
              <span>
                <strong>{info.code === "BH" ? "BH series" : info.code}</strong>{" "}
                {info.code === "BH" ? "Valid across India. Please type the city below." : info.city
                  ? `${info.city}${info.city === info.state ? "" : `, ${info.state}`}`
                  : `${info.state}. Please type the city below.`}
              </span>
            </p>
            {note && (
              <button
                type="button"
                disabled={added}
                onClick={() => onAddToListing(note)}
                className="min-h-9 text-sm font-semibold text-ink underline underline-offset-2 disabled:text-muted disabled:no-underline"
              >
                {added ? "Shown on the listing" : "Show RTO on the listing"}
              </button>
            )}
          </div>
        ) : cleanPlate(value).length >= 8 ? (
          <p className="mt-2 text-xs text-ink">We couldn&apos;t read this number. Check it, or fill in the city yourself.</p>
        ) : null}
      </div>
    </div>
  );
}
