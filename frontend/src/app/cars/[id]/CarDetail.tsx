"use client";

import { clsx } from "clsx";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  BadgeCheck,
  CalendarClock,
  Car,
  Eye,
  Flag,
  Sparkles,
  Heart,
  HandCoins,
  MapPin,
  MessageCircle,
  MessageSquare,
  Pencil,
  Phone,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { FavoriteButton } from "@/components/cars/FavoriteButton";
import { Gallery } from "@/components/cars/Gallery";
import { Spin360 } from "@/components/cars/Spin360";
import { PriceBadge } from "@/components/price/PriceBadge";
import { PriceInsightPanel } from "@/components/price/PriceInsightPanel";
import { CarDetails } from "@/components/cars/SpecGrid";
import { CertifiedPanel } from "@/components/cars/CertifiedPanel";
import { CompareButton } from "@/components/cars/CompareButton";
import { ReportModal } from "@/components/cars/ReportModal";
import { ShareButton } from "@/components/cars/ShareButton";
import { SimilarCars } from "@/components/cars/SimilarCars";
import { EmiCalculator } from "@/components/cars/EmiCalculator";
import { ContactSellerModal, MakeOfferModal } from "@/components/cars/ListingActionsModals";
import { TestDriveModal } from "@/components/cars/TestDriveModal";
import { DealerLogo } from "@/components/dealers/DealerLogo";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import {
  STATUS_STYLES,
} from "@/lib/constants";
import { formatNumber, formatPrice, timeAgo } from "@/lib/format";
import { engagementApi, rememberViewed } from "@/lib/engagement";
import { listingsApi } from "@/lib/listings";
import { phoneDigits, whatsappLink } from "@/lib/testDrives";
import type { ListingIntro } from "@/lib/seo";
import type { ListingDetail } from "@/lib/types";

/** While the live data loads: the car's main facts from the server, so people and search engines get them at once. */
function DetailSkeleton({ intro = null }: { intro?: ListingIntro | null }) {
  return (
    <div className="container-page grid gap-8 pb-20 pt-10 lg:grid-cols-[1fr_380px]" aria-busy="true" aria-label="Loading car">
      <div className="space-y-4">
        <Skeleton className="aspect-[16/10] rounded-3xl" />
        <div className="flex gap-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-20 w-28 rounded-xl" />)}</div>
        {intro?.description ? (
          <p className="glass whitespace-pre-line rounded-2xl p-6 leading-relaxed text-muted">{intro.description}</p>
        ) : (
          <Skeleton className="h-48 rounded-2xl" />
        )}
      </div>
      {intro ? (
        <div className="glass h-fit rounded-2xl p-6">
          <h1 className="font-display text-2xl font-extrabold leading-tight">{intro.title}</h1>
          <p className="mt-2 text-sm text-muted">{intro.facts}</p>
          <p className="mt-4 font-display text-3xl font-extrabold">{intro.price}</p>
          <Skeleton className="mt-6 h-48 rounded-2xl" />
        </div>
      ) : (
        <Skeleton className="h-96 rounded-2xl" />
      )}
    </div>
  );
}

export default function CarDetailPage({ intro = null }: { intro?: ListingIntro | null }) {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading: authLoading } = useAuth();

  const [car, setCar] = useState<ListingDetail | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [offerOpen, setOfferOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [testDriveOpen, setTestDriveOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [featuring, setFeaturing] = useState(false);
  const [view, setView] = useState<"photos" | "spin">("photos");

  useEffect(() => {
    if (authLoading) return; // owners/admins can see hidden listings once signed in
    if (!Number.isInteger(id) || id < 1) {
      setError({ status: 404, message: "Listing not found" });
      return;
    }
    listingsApi
      .get(id)
      .then((loaded) => {
        setCar(loaded);
        if (loaded.status === "active") rememberViewed(loaded.id); // for "Recently viewed" on the homepage
        // Opening the page counts as a view once per device; the API ignores repeats.
        listingsApi
          .recordView(id)
          .then(({ views_count }) => setCar((c) => (c && c.id === id ? { ...c, views_count } : c)))
          .catch(() => undefined); // a missed view count must never break the page
      })
      .catch((err) =>
        setError(err instanceof ApiError ? { status: err.status, message: err.message } : { status: 0, message: "Couldn't load this car" }),
      );
  }, [id, authLoading]);

  // Cars being auctioned live on the auction page.
  useEffect(() => {
    if (car?.auction_id && car.listing_type === "auction") router.replace(`/auctions/${car.auction_id}`);
  }, [car, router]);

  // The server normally sets a fuller title (car, city, price); only fill in when it couldn't.
  useEffect(() => {
    if (car && !intro) document.title = `${car.title} · CarVypaar`;
  }, [car, intro]);

  if (error) {
    return (
      <div className="container-page pb-20 pt-10">
        <EmptyState
          icon={Car}
          title={error.status === 404 ? "This car has left the lot" : "Something went wrong"}
          body={error.status === 404 ? "It may have been sold or removed by the seller." : error.message}
          action={<Link href="/cars" className="rounded-xl bg-accent px-6 py-3 font-semibold text-on-accent">Browse cars</Link>}
        />
      </div>
    );
  }
  if (!car) return <DetailSkeleton intro={intro} />;

  // Verified dealers feature their own cars; admins can feature any live car.
  const canFeature = car.status === "active" && ((car.is_owner && !!car.dealership) || user?.role === "admin");
  const toggleFeatured = async () => {
    setFeaturing(true);
    try {
      const updated = car.is_featured ? await engagementApi.unfeature(car.id) : await engagementApi.feature(car.id, 7);
      setCar(updated);
      toast.success(updated.is_featured ? "Featured for 7 days: it now shows first in search" : "No longer featured");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't update featuring");
    } finally {
      setFeaturing(false);
    }
  };

  const requireLogin = (open: () => void) => () => {
    if (!user) router.push(`/login?next=${encodeURIComponent(pathname)}`);
    else open();
  };

  const status = STATUS_STYLES[car.status];
  const canBuy = car.status === "active" && !car.is_owner;

  return (
    <div className="container-page pb-20 pt-10">
      <Link href="/cars" className="mb-6 inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to all cars
      </Link>

      {/* Phones: photos, then price and actions, then specs. From lg up: two columns. */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="contents lg:block lg:min-w-0 lg:space-y-8">
          <div className="order-1 min-w-0 space-y-8">
          {car.is_owner && (car.status === "pending" || car.status === "rejected") && (
            <div role="status" className={clsx("rounded-2xl border p-4 text-sm",
              car.status === "pending" ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400" : "border-accent/40 bg-accent/10 text-ink")}>
              {car.status === "pending"
                ? "In review: only you can see this listing until an admin approves it. You'll get a notification."
                : "This listing was rejected. Check your notifications for the reason, then edit it to resubmit."}
            </div>
          )}
          {car.images.length >= 3 && (
            <div className="flex gap-1 rounded-xl border border-line p-1 w-fit" role="tablist" aria-label="Media view">
              {([["photos", "Photos"], ["spin", "360° view"]] as const).map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)}
                  className={clsx("rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors",
                    view === id ? "bg-accent text-on-accent" : "text-muted hover:text-fg")}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {view === "spin" && car.images.length >= 3
            ? <Spin360 images={car.images} title={car.title} />
            : <Gallery images={car.images} title={car.title} />}
          </div>

          <div className="order-3 min-w-0 space-y-8">
            <CarDetails car={car} />
          </div>
        </div>

        <aside className="contents lg:sticky lg:top-24 lg:block lg:h-fit lg:space-y-6">
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="glass relative order-2 min-w-0 overflow-hidden rounded-2xl p-6">
            <div className="neon-line absolute inset-x-6 top-0" aria-hidden />
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-ink">{car.year} · {car.make}</p>
                <h1 className="mt-2 font-display text-2xl font-extrabold leading-tight">{car.title}</h1>
              </div>
              <FavoriteButton
                listingId={car.id}
                initial={car.is_favorite}
                size="lg"
                variant="solid"
                className="shrink-0"
                onChange={(fav) => setCar((c) => c && { ...c, is_favorite: fav, favorites_count: c.favorites_count + (fav ? 1 : -1) })}
              />
            </div>
            {car.status !== "active" && (
              <span className={clsx("mt-3 inline-block rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider", status.className)}>
                {status.label}
              </span>
            )}
            <p className="mt-5 font-display text-4xl font-extrabold text-ink">{formatPrice(car.price)}</p>
            {car.price_insight?.rating && (
              <div className="mt-2">
                <PriceBadge rating={car.price_insight.rating} estimate={car.price_insight.estimated_price} size="md" />
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted">
              <span className="flex items-center gap-1"><Eye className="h-3.5 w-3.5" aria-hidden /> {formatNumber(car.views_count)} views</span>
              <span className="flex items-center gap-1"><Heart className="h-3.5 w-3.5" aria-hidden /> {formatNumber(car.favorites_count)} saved</span>
              <span>Listed {timeAgo(car.created_at)}</span>
              {car.is_featured && <span className="flex items-center gap-1 font-semibold text-ink"><Sparkles className="h-3.5 w-3.5" aria-hidden /> Featured</span>}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <ShareButton title={car.title} text={`${car.year} ${car.make} ${car.model} for ${formatPrice(car.price)} on CarVypaar`} />
              {canFeature && (
                <Button size="sm" variant="outline" loading={featuring} onClick={toggleFeatured}>
                  <Sparkles className="h-4 w-4" aria-hidden /> {car.is_featured ? "Stop featuring" : "Feature for 7 days"}
                </Button>
              )}
            </div>

            <div className="mt-6 space-y-3">
              {car.is_owner ? (
                <Link
                  href={`/cars/${car.id}/edit`}
                  className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-accent font-semibold text-on-accent hover:shadow-glow"
                >
                  <Pencil className="h-4 w-4" aria-hidden /> Edit listing
                </Link>
              ) : canBuy ? (
                <>
                  <Button size="lg" className="w-full" onClick={requireLogin(() => setOfferOpen(true))}>
                    <HandCoins className="h-5 w-5" aria-hidden /> Make offer
                  </Button>
                  <Button size="lg" variant="outline" className="w-full" onClick={requireLogin(() => setTestDriveOpen(true))}>
                    <CalendarClock className="h-5 w-5" aria-hidden /> Book test drive
                  </Button>
                  <Button size="lg" variant="outline" className="w-full" onClick={requireLogin(() => setContactOpen(true))}>
                    <MessageSquare className="h-5 w-5" aria-hidden /> Contact seller
                  </Button>
                  {car.dealership && (
                    <div className="grid grid-cols-2 gap-3">
                      <a href={`tel:+${phoneDigits(car.dealership.phone)}`}
                        className="flex h-12 items-center justify-center gap-2 rounded-xl border border-line font-semibold hover:border-accent hover:text-ink">
                        <Phone className="h-4 w-4" aria-hidden /> Call
                      </a>
                      <a href={whatsappLink(car.dealership.phone, `Hi ${car.dealership.name}, I'm interested in the ${car.year} ${car.make} ${car.model} (${formatPrice(car.price)}) on CarVypaar: ${typeof window !== "undefined" ? window.location.href : ""}`)}
                        target="_blank" rel="noopener noreferrer"
                        className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#25D366] font-semibold text-white hover:brightness-95">
                        <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
                      </a>
                    </div>
                  )}
                </>
              ) : (
                <p className="rounded-xl bg-elevated p-4 text-center text-sm text-muted">This car is not available right now.</p>
              )}
              {car.status === "active" && <CompareButton carId={car.id} />}
            </div>
          </motion.div>

          <div className="order-4 min-w-0 space-y-6">
          {car.price_insight && <PriceInsightPanel insight={car.price_insight} askingPrice={car.price} />}

          {car.inspection && <CertifiedPanel inspection={car.inspection} />}

          {car.listing_type === "sale" && car.status === "active" && <EmiCalculator price={car.price} />}

          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 }} className="glass rounded-2xl p-6">
            <h2 className="text-xs font-semibold text-muted">Seller</h2>
            {car.dealership ? (
              <>
                <div className="mt-4 flex items-center gap-4">
                  <DealerLogo dealer={car.dealership} className="h-14 w-14 text-lg" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{car.dealership.name}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-ink">
                      <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> Verified dealer
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                      <MapPin className="h-3 w-3" aria-hidden /> {car.dealership.city} · Listed by {car.seller.full_name}
                    </p>
                  </div>
                </div>
                <Link href={`/dealers/${car.dealership.slug}`} className="mt-4 block text-sm font-semibold text-ink hover:underline">
                  Visit the showroom →
                </Link>
              </>
            ) : (
              <>
                <div className="mt-4 flex items-center gap-4">
                  <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-accent to-accent-deep font-display text-lg font-extrabold text-on-accent">
                    {car.seller.full_name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{car.seller.full_name}</p>
                    <p className="text-xs text-muted">
                      Member since {new Date(car.seller.created_at).toLocaleDateString(undefined, { month: "short", year: "numeric" })}
                    </p>
                    {car.seller.location && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted"><MapPin className="h-3 w-3" aria-hidden /> {car.seller.location}</p>
                    )}
                  </div>
                </div>
                <Link href={`/cars?seller_id=${car.seller.id}`} className="mt-4 block text-sm font-semibold text-ink hover:underline">
                  More cars from this seller →
                </Link>
              </>
            )}
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-elevated/60 p-3 text-xs text-muted">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ink" aria-hidden />
              Never pay before seeing the car in person. Keep conversations on CarVypaar.
            </p>
          </motion.div>
          </div>
        </aside>
      </div>

      {!car.is_owner && (
        <button type="button" onClick={requireLogin(() => setReportOpen(true))}
          className="mt-8 flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
          <Flag className="h-3.5 w-3.5" aria-hidden /> Report this listing
        </button>
      )}

      <SimilarCars listingId={car.id} />

      <MakeOfferModal car={car} open={offerOpen} onClose={() => setOfferOpen(false)} />
      <ContactSellerModal car={car} open={contactOpen} onClose={() => setContactOpen(false)} />
      <TestDriveModal car={car} open={testDriveOpen} onClose={() => setTestDriveOpen(false)} />
      <ReportModal listingId={car.id} open={reportOpen} onClose={() => setReportOpen(false)} />
    </div>
  );
}
