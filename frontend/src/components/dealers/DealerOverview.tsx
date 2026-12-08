"use client";

import { ArrowRight, CarFront, Clock, Download, Eye, HandCoins, Heart, PackageCheck, Star, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ColumnChart } from "@/components/admin/charts";
import { CarCard } from "@/components/cars/CarCard";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError } from "@/lib/api";
import { dealersApi } from "@/lib/dealers";
import { downloadLeadsCsv } from "@/lib/engagement";
import { formatNumber } from "@/lib/format";
import type { DealerDashboard } from "@/lib/types";

function Stat({ icon: Icon, label, value }: { icon: typeof Eye; label: string; value: number }) {
  return (
    <div className="glass rounded-2xl p-5">
      <p className="flex items-center gap-2 text-sm text-muted"><Icon className="h-4 w-4 text-ink" aria-hidden /> {label}</p>
      <p className="mt-2 font-display text-3xl font-extrabold tabular-nums">{formatNumber(value)}</p>
    </div>
  );
}

/** Headline numbers, the most-viewed cars, and a nudge to bring older private listings in. */
export function DealerOverview({ onGo }: { onGo: (tab: "cars" | "import" | "team") => void }) {
  const [data, setData] = useState<DealerDashboard | null>(null);
  const [privateCount, setPrivateCount] = useState(0);
  const [moving, setMoving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const exportLeads = async () => {
    setExporting(true);
    try {
      await downloadLeadsCsv();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't download your leads");
    } finally {
      setExporting(false);
    }
  };

  const load = () => {
    dealersApi.dashboard().then(setData).catch((e) => toast.error(e instanceof ApiError ? e.message : "Couldn't load your dashboard"));
    dealersApi.privateListings().then((r) => setPrivateCount(r.count)).catch(() => setPrivateCount(0));
  };
  useEffect(load, []);

  const claim = async () => {
    setMoving(true);
    try {
      const { moved } = await dealersApi.claimListings();
      toast.success(`${moved} car${moved === 1 ? "" : "s"} moved into your showroom`);
      load();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't move your cars");
    } finally {
      setMoving(false);
    }
  };

  if (!data) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
      </div>
    );
  }

  const s = data.cars_by_status;
  return (
    <div className="space-y-8">
      {privateCount > 0 && (
        <div className="glass flex flex-wrap items-center justify-between gap-4 rounded-2xl border-l-4 border-l-accent p-5">
          <p className="text-sm">
            You have <strong>{privateCount}</strong> car{privateCount === 1 ? "" : "s"} listed under your personal name.
            Move {privateCount === 1 ? "it" : "them"} into your showroom so your whole team can manage {privateCount === 1 ? "it" : "them"}?
          </p>
          <Button size="sm" onClick={claim} loading={moving}>Move to showroom</Button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Stat icon={CarFront} label={`Cars in stock (${formatNumber(s.active ?? 0)} live)`} value={data.cars_total} />
        <Stat icon={Eye} label="Total views" value={data.views_total} />
        <Stat icon={Heart} label="Saved by buyers" value={data.favorites_total} />
        <Stat icon={HandCoins} label="Offers waiting for a reply" value={data.offers_pending} />
        <Stat icon={PackageCheck} label="Sold in the last 30 days" value={data.sold_30d} />
        <Stat icon={Users} label="Team members" value={data.team_size} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_16rem]">
        <ColumnChart title="New viewers per day (last 30 days)" unit="viewers"
          data={data.views_daily.map((d) => ({ date: d.date, value: d.views }))} />
        <div className="glass flex flex-col justify-center rounded-2xl p-5">
          <p className="flex items-center gap-2 text-sm text-muted"><Star className="h-4 w-4 text-ink" aria-hidden /> Buyer rating</p>
          {data.rating_avg !== null ? (
            <>
              <p className="mt-2 font-display text-3xl font-extrabold tabular-nums">{data.rating_avg.toFixed(1)}<span className="text-base text-muted"> / 5</span></p>
              <p className="text-xs text-muted">from {formatNumber(data.rating_count)} review{data.rating_count === 1 ? "" : "s"}</p>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">No reviews yet. Buyers who contact you can rate your dealership.</p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-3 text-sm">
        {(s.pending ?? 0) > 0 && (
          <button type="button" onClick={() => onGo("cars")} className="rounded-full bg-amber-500/15 px-3 py-1.5 font-semibold text-amber-700 dark:text-amber-400">
            {s.pending} waiting for review
          </button>
        )}
        {(s.rejected ?? 0) > 0 && (
          <button type="button" onClick={() => onGo("cars")} className="rounded-full bg-accent/15 px-3 py-1.5 font-semibold text-ink">
            {s.rejected} need changes
          </button>
        )}
        {data.offers_pending > 0 && (
          <Link href="/garage?tab=offers" className="rounded-full bg-elevated px-3 py-1.5 font-semibold hover:text-ink">
            Reply to {data.offers_pending} offer{data.offers_pending === 1 ? "" : "s"} →
          </Link>
        )}
      </div>

      {data.stale_listings.length > 0 && (
        <section className="space-y-3" aria-labelledby="stale-title">
          <h2 id="stale-title" className="flex items-center gap-2 font-display text-xl font-bold">
            <Clock className="h-5 w-5 text-ink" aria-hidden /> Not sold after a month
          </h2>
          <ul className="glass divide-y divide-line rounded-2xl">
            {data.stale_listings.map((s) => (
              <li key={s.listing.id} className="flex flex-wrap items-center gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <Link href={`/cars/${s.listing.id}`} className="font-semibold hover:text-ink">{s.listing.title}</Link>
                  <p className="text-xs text-muted">
                    Listed {s.days_listed} days ago · {formatNumber(s.listing.views_count)} views · {s.favorites} saved
                  </p>
                  <p className="mt-1 text-sm">💡 {s.tip}</p>
                </div>
                <Link href={`/cars/${s.listing.id}/edit`} className="flex h-9 items-center rounded-lg border border-line px-3 text-xs font-semibold hover:border-accent hover:text-ink">Edit price or photos</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5">
        <p className="text-sm">Download every offer, buyer message and test drive as a spreadsheet.</p>
        <Button size="sm" variant="outline" loading={exporting} onClick={exportLeads}>
          <Download className="h-4 w-4" aria-hidden /> Export leads (CSV)
        </Button>
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-xl font-bold">Most viewed cars</h2>
          <button type="button" onClick={() => onGo("cars")} className="flex items-center gap-1 text-sm font-semibold text-ink hover:underline">
            All cars <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
        {data.top_listings.length === 0 ? (
          <div className="glass rounded-2xl p-8 text-center text-sm text-muted">
            No live cars yet.{" "}
            <Link href="/sell" className="font-semibold text-ink hover:underline">List a car</Link> or{" "}
            <button type="button" onClick={() => onGo("import")} className="font-semibold text-ink hover:underline">upload a CSV of your stock</button>.
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {data.top_listings.slice(0, 3).map((car, i) => <CarCard key={car.id} car={car} index={i} />)}
          </div>
        )}
      </section>
    </div>
  );
}
