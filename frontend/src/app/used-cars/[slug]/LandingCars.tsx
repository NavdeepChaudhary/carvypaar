"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { CarCard, CarCardSkeleton } from "@/components/cars/CarCard";
import type { Landing } from "@/lib/landing";
import { listingsApi } from "@/lib/listings";
import type { ListingCard } from "@/lib/types";

/** The cars, sent with the page. If the API was asleep when the page was built, the browser fetches them. */
export function LandingCars({ filter, initial }: { filter: Landing["filter"]; initial: ListingCard[] | null }) {
  const [cars, setCars] = useState(initial);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (initial) return;
    const controller = new AbortController();
    listingsApi
      .search({ ...filter, page: 1, page_size: 12, sort: "newest" }, controller.signal)
      .then((res) => setCars(res.items))
      .catch(() => !controller.signal.aborted && setFailed(true));
    return () => controller.abort();
  }, [filter, initial]);

  if (failed || cars?.length === 0) {
    return (
      <p className="rounded-2xl border border-line bg-surface p-6 text-muted">
        {failed ? "The cars couldn't be loaded right now. " : "No cars are listed here yet. "}
        <Link href="/cars" className="font-semibold text-ink underline underline-offset-2">See all used cars</Link> or{" "}
        <Link href="/sell" className="font-semibold text-ink underline underline-offset-2">list yours for free</Link>.
      </p>
    );
  }
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {cars ? cars.map((car, i) => <CarCard key={car.id} car={car} index={i} />) : [0, 1, 2].map((i) => <CarCardSkeleton key={i} />)}
    </div>
  );
}
