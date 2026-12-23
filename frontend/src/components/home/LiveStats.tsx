"use client";

import { useEffect, useState } from "react";

import { Odometer } from "@/components/Odometer";
import { Skeleton } from "@/components/ui/Skeleton";
import { statsApi } from "@/lib/admin";
import type { PublicStats } from "@/lib/types";

const ITEMS: { key: keyof PublicStats; label: string }[] = [
  { key: "active_listings", label: "Cars for sale" },
  { key: "live_auctions", label: "Live auctions" },
  { key: "auctions_closed", label: "Auctions closed" },
  { key: "members", label: "Members" },
];

/** Homepage counters from live marketplace data (hidden if the API is unreachable). */
export function LiveStats() {
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    statsApi.public().then(setStats).catch(() => setFailed(true));
  }, []);

  if (failed) return null;

  return (
    <section id="stats" className="container-page pt-12" aria-label="Marketplace stats">
      <div className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
        {ITEMS.map(({ key, label }) => (
          <div key={key}>
            {/* div, not p: the skeleton is a block element (a <div> inside <p> breaks hydration) */}
            <div className="font-display text-3xl font-bold sm:text-4xl">
              {stats ? <Odometer value={stats[key]} /> : <Skeleton className="h-12 w-20" />}
            </div>
            <p className="mt-2 text-sm font-medium text-muted">{label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
