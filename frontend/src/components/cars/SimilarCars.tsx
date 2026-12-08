"use client";

import { useEffect, useState } from "react";

import { engagementApi } from "@/lib/engagement";
import type { ListingCard } from "@/lib/types";

import { CarCard } from "./CarCard";

/** "Similar cars": same body type or make, similar price. Hidden when there are none. */
export function SimilarCars({ listingId }: { listingId: number }) {
  const [cars, setCars] = useState<ListingCard[]>([]);
  useEffect(() => {
    engagementApi.similar(listingId).then(setCars).catch(() => setCars([]));
  }, [listingId]);
  if (!cars.length) return null;
  return (
    <section className="mt-14 space-y-5" aria-labelledby="similar-title">
      <h2 id="similar-title" className="font-display text-2xl font-bold">Similar cars</h2>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {cars.slice(0, 3).map((car, i) => <CarCard key={car.id} car={car} index={i} />)}
      </div>
    </section>
  );
}
