"use client";

import { clsx } from "clsx";
import { BadgeCheck, GitCompareArrows, Plus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { CarImage } from "@/components/cars/CarImage";
import { emi } from "@/components/cars/EmiCalculator";
import { PriceBadge } from "@/components/price/PriceBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { MAX_COMPARE, removeFromCompare, useCompare } from "@/lib/compare";
import {
  BODY_OPTIONS,
  CONDITION_OPTIONS,
  FUEL_OPTIONS,
  TRANSMISSION_OPTIONS,
  labelFor,
} from "@/lib/constants";
import { formatKm, formatPrice } from "@/lib/format";
import { listingsApi } from "@/lib/listings";
import type { ListingDetail } from "@/lib/types";

type Row = {
  label: string;
  value: (c: ListingDetail) => ReactNode;
  /** Highlight the best car on this row: the lowest or highest number wins. */
  best?: { score: (c: ListingDetail) => number; prefer: "low" | "high" };
};

const ROWS: Row[] = [
  { label: "Price", value: (c) => formatPrice(c.price), best: { score: (c) => c.price, prefer: "low" } },
  {
    label: "AI price check",
    value: (c) => {
      // The car page carries the full insight; cards carry just the rating.
      const rating = c.price_insight?.rating ?? c.price_rating;
      const estimate = c.price_insight?.estimated_price ?? c.estimated_price;
      return rating ? <PriceBadge rating={rating} estimate={estimate} /> : "–";
    },
  },
  {
    label: "EMI (20% down, 9.5%, 5 yrs)",
    value: (c) => `${formatPrice(Math.round(emi(c.price * 0.8, 9.5, 60)))}/mo`,
    best: { score: (c) => c.price, prefer: "low" },
  },
  { label: "Year", value: (c) => c.year, best: { score: (c) => c.year, prefer: "high" } },
  { label: "Kilometres", value: (c) => formatKm(c.mileage), best: { score: (c) => c.mileage, prefer: "low" } },
  { label: "Fuel", value: (c) => labelFor(FUEL_OPTIONS, c.fuel_type) },
  { label: "Transmission", value: (c) => labelFor(TRANSMISSION_OPTIONS, c.transmission) },
  { label: "Body", value: (c) => labelFor(BODY_OPTIONS, c.body_type) },
  { label: "Condition", value: (c) => labelFor(CONDITION_OPTIONS, c.condition) },
  { label: "Colour", value: (c) => c.color },
  { label: "Location", value: (c) => c.location },
  {
    label: "Seller",
    value: (c) =>
      c.dealership ? (
        <span className="inline-flex items-center gap-1 font-semibold text-ink"><BadgeCheck className="h-4 w-4" aria-hidden /> {c.dealership.name}</span>
      ) : (
        `${c.seller.full_name} (private)`
      ),
  },
  { label: "Photos", value: (c) => c.images.length },
  {
    label: "Features",
    value: (c) =>
      c.features.length ? (
        <ul className="space-y-0.5 text-left">{c.features.map((f) => <li key={f}>• {f}</li>)}</ul>
      ) : "–",
  },
];

function bestIndex(cars: ListingDetail[], row: Row): number | null {
  if (!row.best || cars.length < 2) return null;
  const scores = cars.map(row.best.score);
  const target = row.best.prefer === "low" ? Math.min(...scores) : Math.max(...scores);
  const winners = scores.filter((s) => s === target).length;
  return winners === 1 ? scores.indexOf(target) : null; // no highlight on a tie
}

/** Up to three cars side by side, with the best value on each row highlighted. */
export default function ComparePage() {
  const ids = useCompare();
  const [cars, setCars] = useState<Record<number, ListingDetail | "gone">>({});
  const requested = useRef(new Set<number>()); // fetch each car once, even while a request is in flight

  useEffect(() => {
    ids.filter((id) => !requested.current.has(id)).forEach((id) => {
      requested.current.add(id);
      listingsApi.get(id)
        .then((c) => setCars((m) => ({ ...m, [id]: c })))
        .catch(() => setCars((m) => ({ ...m, [id]: "gone" })));
    });
  }, [ids]);

  const loaded = ids.map((id) => cars[id]).filter((c): c is ListingDetail => !!c && c !== "gone");
  const loading = ids.some((id) => !(id in cars));
  const gone = ids.filter((id) => cars[id] === "gone");

  return (
    <div className="container-page pb-24 pt-10">
      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-ink">Side by side</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold uppercase sm:text-4xl">Compare cars</h1>

      {ids.length === 0 ? (
        <div className="mt-8">
          <EmptyState icon={GitCompareArrows} title="Nothing to compare yet"
            body={`Open any car and tap “Compare”. Add up to ${MAX_COMPARE} cars to see them side by side.`}
            action={<Link href="/cars" className="rounded-xl bg-accent px-6 py-3 font-semibold text-on-accent hover:shadow-glow">Browse cars</Link>} />
        </div>
      ) : loading && !loaded.length ? (
        <Skeleton className="mt-8 h-96 rounded-2xl" />
      ) : (
        <div className="mt-8 space-y-4">
          {gone.length > 0 && (
            <p className="rounded-xl bg-amber-500/10 p-3 text-sm">
              {gone.length} car{gone.length === 1 ? " is" : "s are"} no longer available and {gone.length === 1 ? "was" : "were"} removed.{" "}
              <button type="button" className="font-semibold text-ink hover:underline" onClick={() => gone.forEach(removeFromCompare)}>OK</button>
            </p>
          )}
          <div className="glass overflow-x-auto rounded-2xl">
            <table className="w-full min-w-[640px] table-fixed text-sm">
              <thead>
                <tr className="border-b border-line align-top">
                  <th scope="col" className="w-40 p-4 text-left text-xs font-semibold uppercase tracking-wide text-muted">Car</th>
                  {loaded.map((c) => (
                    <th key={c.id} scope="col" className="p-4 text-left font-normal">
                      <div className="relative">
                        <CarImage src={c.images[0]?.url} alt={c.title} className="aspect-[16/10] w-full rounded-xl" />
                        <button type="button" onClick={() => removeFromCompare(c.id)} aria-label={`Remove ${c.title} from compare`}
                          className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80">
                          <X className="h-4 w-4" aria-hidden />
                        </button>
                      </div>
                      <Link href={`/cars/${c.id}`} className="mt-3 line-clamp-2 block font-semibold hover:text-ink">{c.title}</Link>
                    </th>
                  ))}
                  {loaded.length < MAX_COMPARE && (
                    <th scope="col" className="p-4 font-normal">
                      <Link href="/cars" className="flex aspect-[16/10] w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line text-sm font-semibold text-muted hover:border-accent hover:text-ink">
                        <Plus className="h-5 w-5" aria-hidden /> Add a car
                      </Link>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ROWS.map((row) => {
                  const best = bestIndex(loaded, row);
                  return (
                    <tr key={row.label} className="align-top">
                      <th scope="row" className="p-4 text-left text-xs font-semibold uppercase tracking-wide text-muted">{row.label}</th>
                      {loaded.map((c, i) => (
                        <td key={c.id} className={clsx("p-4", i === best && "bg-emerald-500/10 font-semibold text-emerald-700 dark:text-emerald-400")}>
                          {row.value(c)}
                        </td>
                      ))}
                      {loaded.length < MAX_COMPARE && <td />}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">Green marks the best value on a row. The EMI is an estimate; your lender sets the real rate.</p>
        </div>
      )}
    </div>
  );
}
