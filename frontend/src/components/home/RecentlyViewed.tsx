"use client";

import { useEffect, useState } from "react";

import { CarCard } from "@/components/cars/CarCard";
import { engagementApi, readRecent } from "@/lib/engagement";
import type { ListingCard } from "@/lib/types";

/** Cars this browser looked at recently (still for sale), most recent first. */
export function RecentlyViewed() {
  const [cars, setCars] = useState<ListingCard[]>([]);
  useEffect(() => {
    const ids = readRecent();
    if (!ids.length) return;
    engagementApi.recentlyViewed(ids)
      .then((page) => setCars(page.items.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))))
      .catch(() => setCars([]));
  }, []);
  if (!cars.length) return null;
  return (
    <section className="container-page py-12" aria-labelledby="recent-title">
      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-ink">Pick up where you left off</p>
      <h2 id="recent-title" className="mt-2 font-display text-2xl font-extrabold uppercase sm:text-3xl">Recently viewed</h2>
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {cars.slice(0, 4).map((car, i) => <CarCard key={car.id} car={car} index={i} />)}
      </div>
    </section>
  );
}
