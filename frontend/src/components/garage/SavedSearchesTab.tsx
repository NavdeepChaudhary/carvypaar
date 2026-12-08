"use client";

import { BellRing, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError } from "@/lib/api";
import { engagementApi } from "@/lib/engagement";
import { timeAgo } from "@/lib/format";
import { toQueryString } from "@/lib/listings";
import type { SavedSearch } from "@/lib/types";

/** Searches I saved; each sends a notification when a new matching car goes live. */
export function SavedSearchesTab() {
  const [items, setItems] = useState<SavedSearch[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    engagementApi.savedSearches().then(setItems).catch(() => setItems([]));
  }, []);

  const remove = async (s: SavedSearch) => {
    setBusy(s.id);
    try {
      await engagementApi.deleteSearch(s.id);
      setItems((list) => list?.filter((x) => x.id !== s.id) ?? null);
      toast.success("Alert removed");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't remove it");
    } finally {
      setBusy(null);
    }
  };

  if (!items) return <div className="space-y-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>;
  if (!items.length) {
    return (
      <EmptyState icon={BellRing} title="No saved searches"
        body="Search for cars, set your filters (make, budget, city…) and tap “Alert me about new matches”. We'll notify you the moment a matching car goes live."
        action={<Link href="/cars" className="rounded-xl bg-accent px-6 py-3 font-semibold text-on-accent hover:shadow-glow">Search cars</Link>} />
    );
  }
  return (
    <ul className="space-y-3">
      {items.map((s) => (
        <li key={s.id} className="glass flex flex-wrap items-center gap-4 rounded-2xl p-4">
          <BellRing className="h-5 w-5 shrink-0 text-ink" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{s.name}</p>
            <p className="text-xs text-muted">
              Saved {timeAgo(s.created_at)}{s.last_alert_at ? ` · last match ${timeAgo(s.last_alert_at)}` : " · no new matches yet"}
            </p>
          </div>
          <Link href={`/cars${toQueryString(Object.fromEntries(Object.entries(s.filters).map(([k, v]) => [k, String(v)])))}`}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-semibold hover:border-accent hover:text-ink">
            <Search className="h-3.5 w-3.5" aria-hidden /> See cars
          </Link>
          <button type="button" disabled={busy === s.id} onClick={() => remove(s)} aria-label={`Delete the alert “${s.name}”`}
            className="grid h-9 w-9 place-items-center rounded-lg border border-line text-muted hover:border-red-500 hover:text-red-600 disabled:opacity-50">
            <Trash2 className="h-4 w-4" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}
