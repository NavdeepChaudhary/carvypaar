"use client";

import { ArrowLeft, BadgeCheck, CarFront, Globe, Mail, MapPin, MessageCircle, Phone, Store } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { CarCard, CarCardSkeleton } from "@/components/cars/CarCard";
import { ShareButton } from "@/components/cars/ShareButton";
import { DealerLogo } from "@/components/dealers/DealerLogo";
import { DealerReviews, Stars } from "@/components/dealers/DealerReviews";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError } from "@/lib/api";
import { SORT_OPTIONS } from "@/lib/constants";
import { dealersApi } from "@/lib/dealers";
import { formatNumber } from "@/lib/format";
import { listingsApi } from "@/lib/listings";
import { phoneDigits, whatsappLink } from "@/lib/testDrives";
import type { DealershipPublic, ListingCard, Page } from "@/lib/types";

/** A verified dealer's public page: who they are, how to reach them, and their cars. */
export default function Showroom() {
  const { slug } = useParams<{ slug: string }>();
  const [dealer, setDealer] = useState<DealershipPublic | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [cars, setCars] = useState<Page<ListingCard> | null>(null);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("newest");
  // Keep the header's stars in step when someone posts or edits a review.
  const onRatingChange = useCallback((avg: number | null, count: number) =>
    setDealer((d) => (d && (d.rating_avg !== avg || d.rating_count !== count) ? { ...d, rating_avg: avg, rating_count: count } : d)), []);

  useEffect(() => {
    dealersApi.showroom(slug).then(setDealer).catch((e) =>
      setError(e instanceof ApiError ? { status: e.status, message: e.message } : { status: 0, message: "Couldn't load this dealer" }));
  }, [slug]);

  useEffect(() => {
    if (!dealer) return;
    setCars(null);
    listingsApi.search({ dealership_id: dealer.id, page, sort, page_size: 12 }).then(setCars).catch(() =>
      setCars({ items: [], total: 0, page: 1, page_size: 12, pages: 1 }));
  }, [dealer, page, sort]);

  if (error) {
    return (
      <div className="container-page pb-20 pt-10">
        <EmptyState icon={Store} title={error.status === 404 ? "Dealer not found" : "Something went wrong"}
          body={error.status === 404 ? "This showroom may have moved or is no longer listed." : error.message}
          action={<Link href="/dealers" className="rounded-xl bg-accent px-6 py-3 font-semibold text-on-accent hover:shadow-glow">All dealers</Link>} />
      </div>
    );
  }

  if (!dealer) {
    return (
      <div className="container-page space-y-6 pb-20 pt-10" aria-busy="true">
        <Skeleton className="h-48 rounded-2xl" />
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <CarCardSkeleton key={i} />)}</div>
      </div>
    );
  }

  const since = new Date(dealer.approved_at ?? dealer.created_at).toLocaleDateString(undefined, { month: "short", year: "numeric" });
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${dealer.name}, ${dealer.address}, ${dealer.city}`)}`;

  return (
    <div className="container-page pb-20 pt-8">
      <Link href="/dealers" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All dealers
      </Link>

      <section className="glass mt-4 grid gap-6 rounded-2xl p-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-5 sm:flex-row">
          <DealerLogo dealer={dealer} className="h-24 w-24 text-3xl" />
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-3xl font-extrabold">{dealer.name}</h1>
              <ShareButton title={dealer.name} text={`${dealer.name}, ${dealer.city}: verified car dealer on CarVypaar`} />
            </div>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="flex items-center gap-1 font-semibold text-ink"><BadgeCheck className="h-4 w-4" aria-hidden /> Verified dealer</span>
              <span className="text-muted">On CarVypaar since {since}</span>
            </p>
            <p className="flex items-center gap-4 text-sm text-muted">
              <span className="flex items-center gap-1"><CarFront className="h-4 w-4" aria-hidden /> {formatNumber(dealer.active_cars)} for sale</span>
              <span>{formatNumber(dealer.sold_cars)} sold</span>
              {dealer.rating_avg !== null && (
                <a href="#reviews" className="flex items-center gap-1.5 hover:text-ink">
                  <Stars value={dealer.rating_avg} /> <span className="font-semibold text-fg">{dealer.rating_avg.toFixed(1)}</span> ({formatNumber(dealer.rating_count)})
                </a>
              )}
            </p>
            {dealer.description && <p className="max-w-2xl whitespace-pre-line pt-2 text-sm">{dealer.description}</p>}
          </div>
        </div>
        <address className="space-y-3 rounded-xl bg-elevated/60 p-4 text-sm not-italic">
          <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="flex gap-2 hover:text-ink">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> <span>{dealer.address}, {dealer.city}</span>
          </a>
          <div className="grid grid-cols-2 gap-2">
            <a href={`tel:+${phoneDigits(dealer.phone)}`}
              className="flex h-10 items-center justify-center gap-2 rounded-lg border border-line bg-surface font-semibold hover:border-accent hover:text-ink">
              <Phone className="h-4 w-4" aria-hidden /> Call
            </a>
            <a href={whatsappLink(dealer.phone, `Hi ${dealer.name}, I found your showroom on CarVypaar and I'd like to know more about your cars.`)}
              target="_blank" rel="noopener noreferrer"
              className="flex h-10 items-center justify-center gap-2 rounded-lg bg-[#25D366] font-semibold text-white hover:brightness-95">
              <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
            </a>
          </div>
          <p className="flex items-center gap-2 text-muted"><Phone className="h-4 w-4" aria-hidden /> {dealer.phone}</p>
          {dealer.email && (
            <a href={`mailto:${dealer.email}`} className="flex items-center gap-2 hover:text-ink">
              <Mail className="h-4 w-4" aria-hidden /> <span className="truncate">{dealer.email}</span>
            </a>
          )}
          {dealer.website && (
            <a href={dealer.website} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-2 hover:text-ink">
              <Globe className="h-4 w-4" aria-hidden /> <span className="truncate">{dealer.website.replace(/^https?:\/\//, "")}</span>
            </a>
          )}
        </address>
      </section>

      <section className="mt-10 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-2xl font-bold">Cars for sale {cars && <span className="text-muted">({formatNumber(cars.total)})</span>}</h2>
          <div className="w-56">
            <Select label="Sort by" hideLabel options={SORT_OPTIONS} value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} />
          </div>
        </div>
        {!cars ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <CarCardSkeleton key={i} />)}</div>
        ) : cars.items.length === 0 ? (
          <EmptyState icon={CarFront} title="No cars right now" body="New stock arrives often. Check back soon, or call the showroom." />
        ) : (
          <>
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {cars.items.map((car, i) => <CarCard key={car.id} car={car} index={i} />)}
            </div>
            <Pagination page={cars.page} pages={cars.pages} onChange={setPage} />
          </>
        )}
      </section>

      <DealerReviews slug={dealer.slug} dealerName={dealer.name} onRatingChange={onRatingChange} />
    </div>
  );
}
