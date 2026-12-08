"use client";

import { BadgeCheck, CarFront, MapPin, Search, Store } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { DealerLogo } from "@/components/dealers/DealerLogo";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import { dealersApi } from "@/lib/dealers";
import { formatNumber } from "@/lib/format";
import type { DealershipPublic, Page } from "@/lib/types";

/** Directory of verified dealers. */
export default function DealersPage() {
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [query, setQuery] = useState({ q: "", city: "" });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<DealershipPublic> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    setError(null);
    dealersApi
      .directory({ q: query.q || undefined, city: query.city || undefined, page })
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Couldn't load dealers"));
  }, [query, page]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setQuery({ q: q.trim(), city: city.trim() });
    setPage(1);
  };

  const input = "h-12 w-full rounded-xl border border-line bg-elevated/60 pl-10 pr-3 text-sm focus:border-accent focus:outline-none";

  return (
    <div className="container-page pb-20 pt-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-ink">Verified dealers</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold uppercase sm:text-4xl">Dealer showrooms</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">Every dealer here has been checked by our team. Browse their stock or visit a showroom near you.</p>
        </div>
        <Link href={user ? "/dealer" : "/login?next=/dealer"}
          className="flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-on-accent hover:shadow-glow">
          <Store className="h-4 w-4" aria-hidden /> Are you a dealer?
        </Link>
      </div>

      <form onSubmit={submit} role="search" className="mt-8 grid gap-3 sm:grid-cols-[1fr_16rem_auto]">
        <div className="relative">
          <label htmlFor="dealer-q" className="sr-only">Dealer name</label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input id="dealer-q" value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} placeholder="Dealer name" className={input} />
        </div>
        <div className="relative">
          <label htmlFor="dealer-city" className="sr-only">City</label>
          <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input id="dealer-city" value={city} onChange={(e) => setCity(e.target.value)} maxLength={120} placeholder="City" className={input} />
        </div>
        <button type="submit" className="h-12 rounded-xl bg-accent px-6 text-sm font-semibold text-on-accent hover:shadow-glow">Search</button>
      </form>

      <div className="mt-8">
        {error ? (
          <p className="glass rounded-2xl p-8 text-center text-sm text-muted">{error}</p>
        ) : !data ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}
          </div>
        ) : data.items.length === 0 ? (
          <EmptyState icon={Store} title="No dealers found" body={query.q || query.city ? "Try another name or city." : "Verified dealers will appear here soon."} />
        ) : (
          <div className="space-y-8">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {data.items.map((d) => (
                <Link key={d.id} href={`/dealers/${d.slug}`}
                  className="glass group flex flex-col rounded-2xl p-5 transition-all hover:-translate-y-1 hover:border-accent/50 hover:shadow-glow">
                  <div className="flex items-center gap-4">
                    <DealerLogo dealer={d} className="h-14 w-14 text-lg" />
                    <div className="min-w-0">
                      <h2 className="truncate font-semibold group-hover:text-ink">{d.name}</h2>
                      <p className="flex items-center gap-1 text-xs font-semibold text-ink"><BadgeCheck className="h-3.5 w-3.5" aria-hidden /> Verified dealer</p>
                    </div>
                  </div>
                  {d.description && <p className="mt-4 line-clamp-2 text-sm text-muted">{d.description}</p>}
                  <div className="mt-auto flex items-center justify-between gap-3 border-t border-line/60 pt-3 text-xs text-muted [&:not(:first-child)]:mt-4">
                    <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden /> {d.city}</span>
                    <span className="flex items-center gap-1"><CarFront className="h-3.5 w-3.5" aria-hidden /> {formatNumber(d.active_cars)} car{d.active_cars === 1 ? "" : "s"}</span>
                  </div>
                </Link>
              ))}
            </div>
            <Pagination page={data.page} pages={data.pages} onChange={setPage} />
          </div>
        )}
      </div>
    </div>
  );
}
