import { ArrowRight, BadgeCheck, Car, Gauge, Gavel, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Hero } from "@/components/Hero";
import { DealGauge } from "@/components/home/DealGauge";
import { HowItWorks } from "@/components/home/HowItWorks";
import { LiveAuctionsStrip } from "@/components/home/LiveAuctionsStrip";
import { RecentlyViewed } from "@/components/home/RecentlyViewed";
import { LiveStats } from "@/components/home/LiveStats";
import { TopPicks } from "@/components/home/TopPicks";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const img = (id: string, w = 800) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=70`;

const BODY_TYPES = [
  { value: "hatchback", label: "Hatchbacks", blurb: "Easy city drivers", photo: "1549399542-7e3f8b79c341" },
  { value: "sedan", label: "Sedans", blurb: "Comfort for the long haul", photo: "1555215695-3004980ad54e" },
  { value: "suv", label: "SUVs", blurb: "Room for everything", photo: "1533473359331-0135ef1b58bf" },
  { value: "coupe", label: "Coupes", blurb: "Built to thrill", photo: "1503376780353-7e6692767b70" },
  { value: "convertible", label: "Convertibles", blurb: "Roof down, sun out", photo: "1525609004556-c46c7d6cf023" },
];

const FEATURES = [
  {
    icon: Car,
    title: "Buy and sell",
    body: "List your car in minutes with up to 10 photos. Filter cars by make, price, mileage and more.",
  },
  {
    icon: Gavel,
    title: "Live auctions",
    body: "Bid in real time with live countdowns. Anti-sniping protection keeps every auction fair to the last second.",
  },
  {
    icon: Gauge,
    title: "AI price check",
    body: "Our model estimates what any car is worth and flags each listing as a great deal, fair, or overpriced.",
  },
  {
    icon: ShieldCheck,
    title: "Verified listings",
    body: "Every listing is reviewed before it goes live, so you only see real cars from real sellers.",
  },
];

export default function HomePage() {
  return (
    <>
      <Hero />
      <LiveStats />

      {/* Choose your ride */}
      <section className="container-page pt-20" aria-labelledby="types-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="types-heading" className="section-title">Choose your ride</h2>
            <p className="mt-1 text-sm text-muted">Find the right car for your next adventure.</p>
          </div>
          <Link
            href="/cars"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold hover:border-accent"
          >
            View all cars <ArrowRight className="h-4 w-4 text-ink dark:text-accent" aria-hidden />
          </Link>
        </div>
        <ul className="-mx-4 mt-8 flex snap-x gap-3 overflow-x-auto px-4 lg:mx-0 lg:h-96 lg:overflow-visible lg:px-0">
          {BODY_TYPES.map((t) => (
            <li
              key={t.value}
              className="group h-72 w-3/5 shrink-0 snap-center transition-[flex-grow] duration-500 ease-out sm:w-2/5 lg:h-auto lg:w-0 lg:shrink lg:grow lg:focus-within:grow-[2.6] lg:hover:grow-[2.6]"
            >
              <Link
                href={`/cars?body_type=${t.value}`}
                className="relative block h-full overflow-hidden rounded-2xl bg-navy-soft text-white"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img(t.photo, 900)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-navy via-navy/30 to-transparent" />
                <span className="absolute inset-x-5 bottom-5 whitespace-nowrap">
                  <span className="block font-display text-xl font-bold">{t.label}</span>
                  <span className="block text-sm text-white/80 transition-opacity duration-300 lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
                    {t.blurb}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Promo banners */}
      <section className="container-page grid gap-5 pt-12 lg:grid-cols-2" aria-label="Highlights">
        <div className="relative overflow-hidden rounded-2xl bg-navy p-8 text-white sm:p-10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img("1544636331-e26879cd4d9b", 1000)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-50" />
          <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-navy via-navy/80 to-transparent" />
          <div className="relative max-w-xs">
            <p className="text-sm font-semibold text-white/80">Live auctions</p>
            <p className="mt-1 font-display text-3xl font-extrabold leading-tight">
              Bid live. Win fair.
            </p>
            <p className="mt-2 text-sm text-white/75">A late bid extends the clock, so nobody gets sniped at the last second.</p>
            <Link
              href="/auctions"
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg bg-accent px-5 text-sm font-bold text-on-accent hover:shadow-glow"
            >
              Start bidding <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-line bg-surface p-8 sm:p-10">
          <DealGauge className="mb-6 w-full max-w-[17rem] sm:absolute sm:bottom-8 sm:right-6 sm:mb-0 sm:w-[44%]" />
          <div className="relative sm:max-w-[15rem]">
            <p className="text-sm font-semibold text-muted">AI price check</p>
            <p className="mt-1 font-display text-3xl font-extrabold leading-tight">
              What&apos;s your car really worth?
            </p>
            <p className="mt-2 text-sm text-muted">A free estimate in seconds, with the factors behind it.</p>
            <Link
              href="/price-check"
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg bg-navy px-5 text-sm font-bold text-white hover:bg-navy-soft"
            >
              Check my price <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      <RecentlyViewed />
      <TopPicks />
      <LiveAuctionsStrip />

      <HowItWorks />

      {/* Why CarVypaar */}
      <section className="container-page grid gap-10 pt-24 lg:grid-cols-[1fr_2fr]" aria-labelledby="why-heading">
        <h2 id="why-heading" className="section-title max-w-xs">Built for people who love cars</h2>
        <dl className="grid gap-x-10 sm:grid-cols-2">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="border-t border-line py-6">
              <dt className="flex items-center gap-3 font-display text-lg font-bold">
                <Icon className="h-5 w-5 text-ink dark:text-accent" aria-hidden /> {title}
              </dt>
              <dd className="mt-2 text-sm leading-relaxed text-muted">{body}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Closing call to action */}
      <section className="container-page pb-20 pt-20" aria-label="Get started">
        <div className="relative overflow-hidden rounded-3xl bg-navy px-8 py-12 text-white sm:px-12">
          <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <p className="flex items-center gap-2 text-sm font-semibold text-accent">
                <BadgeCheck className="h-4 w-4" aria-hidden /> Free to join
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold leading-tight sm:text-4xl">
                Ready to find your next car, or sell the one you have?
              </h2>
              <p className="mt-3 text-white/70">Create an account to save cars, bid in auctions and list your own.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/register"
                className="inline-flex h-12 items-center rounded-lg bg-accent px-7 font-bold text-on-accent hover:shadow-glow"
              >
                Create free account
              </Link>
              <Link
                href="/sell"
                className="inline-flex h-12 items-center rounded-lg border border-white/25 px-7 font-semibold text-white hover:border-accent hover:text-accent"
              >
                Sell your car
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
