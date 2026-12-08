"use client";

import { clsx } from "clsx";
import { CarFront, ImagePlus, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { CarImage } from "@/components/cars/CarImage";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError } from "@/lib/api";
import { STATUS_STYLES } from "@/lib/constants";
import { dealersApi } from "@/lib/dealers";
import { formatKm, formatNumber, formatPrice } from "@/lib/format";
import { listingsApi } from "@/lib/listings";

import { QuickPhotosModal } from "./QuickPhotosModal";
import type { DealerListingRow, ListingStatus } from "@/lib/types";

const FILTERS: { id: ListingStatus | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Live" },
  { id: "pending", label: "In review" },
  { id: "rejected", label: "Needs changes" },
  { id: "inactive", label: "Hidden" },
  { id: "sold", label: "Sold" },
];

const ACTION = "inline-flex h-8 items-center rounded-lg border border-line px-2.5 text-xs font-semibold transition-colors hover:border-accent hover:text-ink disabled:opacity-50";

/** Every car of the dealership, whoever listed it, with quick status changes. */
export function DealerCars() {
  const [rows, setRows] = useState<DealerListingRow[] | null>(null);
  const [filter, setFilter] = useState<ListingStatus | "all">("all");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<DealerListingRow | null>(null);
  const [photosFor, setPhotosFor] = useState<DealerListingRow["listing"] | null>(null);

  useEffect(() => {
    dealersApi.listings().then(setRows).catch((e) => {
      toast.error(e instanceof ApiError ? e.message : "Couldn't load your cars");
      setRows([]);
    });
  }, []);

  const noPhotos = rows?.filter((r) => r.listing.image_count === 0).length ?? 0;

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows?.length ?? 0 };
    rows?.forEach((r) => { c[r.listing.status] = (c[r.listing.status] ?? 0) + 1; });
    return c;
  }, [rows]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (rows ?? []).filter((r) =>
      (filter === "all" || r.listing.status === filter) &&
      (!term || `${r.listing.title} ${r.listing.make} ${r.listing.model} ${r.listed_by}`.toLowerCase().includes(term)));
  }, [rows, filter, q]);

  const setStatus = async (row: DealerListingRow, status: "active" | "inactive" | "sold") => {
    setBusy(row.listing.id);
    try {
      const updated = await listingsApi.update(row.listing.id, { status });
      setRows((list) => list?.map((r) => (r.listing.id === row.listing.id ? { ...r, listing: { ...r.listing, status: updated.status } } : r)) ?? null);
      toast.success(status === "sold" ? "Marked as sold" : status === "active" ? "Car is live again" : "Car hidden");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't update the car");
    } finally {
      setBusy(null);
    }
  };

  const doDelete = async () => {
    if (!deleting) return;
    const id = deleting.listing.id;
    setBusy(id);
    try {
      await listingsApi.remove(id);
      setRows((list) => list?.filter((r) => r.listing.id !== id) ?? null);
      toast.success("Car deleted");
      setDeleting(null);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't delete the car");
    } finally {
      setBusy(null);
    }
  };

  if (!rows) return <Skeleton className="h-96 rounded-2xl" />;
  if (rows.length === 0) {
    return (
      <EmptyState icon={CarFront} title="No cars yet" body="Cars you or your team list appear here."
        action={<Link href="/sell" className="rounded-xl bg-accent px-6 py-3 font-semibold text-on-accent hover:shadow-glow">List a car</Link>} />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter cars by status">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} onClick={() => setFilter(f.id)}
              className={clsx("h-9 rounded-xl px-3 text-sm font-semibold transition-colors",
                filter === f.id ? "bg-accent text-on-accent" : "border border-line bg-surface hover:border-accent")}>
              {f.label} <span className="tabular-nums opacity-70">{counts[f.id] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-3">
          <div className="relative flex-1 lg:w-64">
            <label htmlFor="dealer-car-search" className="sr-only">Search your cars</label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input id="dealer-car-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search make, model, team member"
              className="h-10 w-full rounded-xl border border-line bg-elevated/60 pl-9 pr-3 text-sm focus:border-accent focus:outline-none" />
          </div>
          <Link href="/sell" className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent hover:shadow-glow">
            <Plus className="h-4 w-4" aria-hidden /> Add car
          </Link>
        </div>
      </div>

      {noPhotos > 0 && (
        <p className="rounded-xl bg-amber-500/10 p-3 text-sm">
          <strong>{noPhotos}</strong> car{noPhotos === 1 ? " has" : "s have"} no photos yet. Cars with photos get far more views: click “Add photos” on a row to upload them.
        </p>
      )}

      {shown.length === 0 ? (
        <p className="glass rounded-2xl p-8 text-center text-sm text-muted">No cars match.</p>
      ) : (
        <div className="glass overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead className="border-b border-line bg-elevated/60 text-xs uppercase tracking-wide text-muted">
              <tr>
                {["Car", "Price", "Status", "Views", "Offers", "Listed by", "Actions"].map((h) => (
                  <th key={h} scope="col" className="px-4 py-3 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shown.map((row) => {
                const l = row.listing;
                const st = STATUS_STYLES[l.status];
                const locked = busy === l.id;
                return (
                  <tr key={l.id} className="align-middle">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <CarImage src={l.cover_image} alt={l.title} className="h-12 w-20 shrink-0 rounded-lg" />
                        <div className="min-w-0">
                          <Link href={`/cars/${l.id}`} className="line-clamp-1 font-semibold hover:text-ink">{l.title}</Link>
                          <p className="text-xs text-muted">
                            {l.year} · {formatKm(l.mileage)} ·{" "}
                            <button type="button" onClick={() => setPhotosFor(l)}
                              className={clsx("inline-flex items-center gap-1 font-semibold hover:underline", l.image_count === 0 ? "text-red-600 dark:text-red-400" : "text-ink")}>
                              <ImagePlus className="h-3 w-3" aria-hidden />
                              {l.image_count === 0 ? "Add photos" : `${l.image_count} photo${l.image_count === 1 ? "" : "s"}`}
                            </button>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-ink">{formatPrice(l.price)}</td>
                    <td className="px-4 py-3">
                      <span className={clsx("rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide", st.className)}>{st.label}</span>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{formatNumber(l.views_count)}</td>
                    <td className="px-4 py-3 tabular-nums">
                      {row.offers_pending > 0 ? (
                        <Link href="/garage?tab=offers" className="font-semibold text-ink hover:underline">{row.offers_pending} new</Link>
                      ) : "–"}
                    </td>
                    <td className="px-4 py-3">{row.listed_by}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <Link href={`/cars/${l.id}/edit`} className={ACTION}>Edit</Link>
                        {l.status === "active" && (
                          <>
                            <button type="button" disabled={locked} className={ACTION} onClick={() => setStatus(row, "sold")}>Sold</button>
                            <button type="button" disabled={locked} className={ACTION} onClick={() => setStatus(row, "inactive")}>Hide</button>
                          </>
                        )}
                        {(l.status === "inactive" || l.status === "sold") && (
                          <button type="button" disabled={locked} className={ACTION} onClick={() => setStatus(row, "active")}>Relist</button>
                        )}
                        <button type="button" disabled={locked} className={clsx(ACTION, "hover:border-red-500 hover:text-red-600")} onClick={() => setDeleting(row)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <QuickPhotosModal car={photosFor} onClose={() => setPhotosFor(null)}
        onUploaded={(id, count, cover) => setRows((list) => list?.map((r) => r.listing.id === id
          ? { ...r, listing: { ...r.listing, image_count: count, cover_image: r.listing.cover_image ?? cover } } : r) ?? null)} />

      <Modal open={!!deleting} onClose={() => setDeleting(null)} title="Delete this car?"
        description={deleting ? <>“{deleting.listing.title}”, its photos, offers and messages will be deleted. This can&apos;t be undone.</> : undefined}>
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setDeleting(null)}>Keep it</Button>
          <Button loading={busy === deleting?.listing.id} onClick={doDelete}>Delete</Button>
        </div>
      </Modal>
    </div>
  );
}
