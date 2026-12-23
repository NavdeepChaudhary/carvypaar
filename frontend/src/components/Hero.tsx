"use client";

import { clsx } from "clsx";
import { motion } from "framer-motion";
import { Car, Gauge, Gavel, Search, Tag } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import type { DrawnBody } from "@/components/home/CarArt";
import { HeroCar } from "@/components/home/HeroCar";
import { BODY_OPTIONS, FUEL_OPTIONS, labelFor } from "@/lib/constants";

const PRICE_OPTIONS = [
  { value: "", label: "Any price" },
  { value: "500000", label: "Under ₹5 L" },
  { value: "1000000", label: "Under ₹10 L" },
  { value: "2500000", label: "Under ₹25 L" },
  { value: "5000000", label: "Under ₹50 L" },
];

/** Body types with their own hero car, in the order of the picker. */
const DRAWN: DrawnBody[] = ["hatchback", "sedan", "suv", "coupe", "convertible"];
const isDrawn = (v: string): v is DrawnBody => (DRAWN as string[]).includes(v);

type Tab = "buy" | "auction" | "sell";
const TABS: { id: Tab; label: string; short: string; icon: typeof Car }[] = [
  { id: "buy", label: "Buy a car", short: "Buy", icon: Car },
  { id: "auction", label: "Live auctions", short: "Auctions", icon: Gavel },
  { id: "sell", label: "Sell my car", short: "Sell", icon: Tag },
];

const fieldClass =
  "h-12 w-full rounded-lg border border-line bg-bg px-3 text-sm text-fg focus:border-accent focus:outline-none";
const labelClass = "mb-1.5 block text-xs font-semibold text-muted";

/** Homepage hero: a car that follows the chosen body type, and the tabbed search panel. */
export function Hero() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("buy");
  const [query, setQuery] = useState("");
  const [body, setBody] = useState("");
  const [car, setCar] = useState<DrawnBody>("sedan");
  const [fuel, setFuel] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (body) params.set("body_type", body);
    if (fuel) params.set("fuel_type", fuel);
    if (maxPrice) params.set("max_price", maxPrice);
    router.push(`/cars${params.size ? `?${params}` : ""}`);
  };

  const pickBody = (value: string) => {
    setBody(value);
    if (isDrawn(value)) setCar(value); // other body types keep the car that's already there
  };

  return (
    <section className="relative">
      {/* Night road: the car drives in and its headlights light up the headline. */}
      <div className="relative overflow-hidden bg-navy text-white">
        <div className="container-page relative grid gap-10 pb-40 pt-12 lg:grid-cols-[1fr_1.25fr] lg:items-end lg:gap-8 lg:pb-44 lg:pt-20">
          <div className="relative z-10 lg:pb-16">
            <h1 className="max-w-xl animate-lit font-display text-5xl font-extrabold leading-[0.98] tracking-tight sm:text-6xl xl:text-7xl">
              Drive what moves you, your way.
            </h1>
            <p className="mt-6 max-w-md text-base leading-relaxed text-white/90 sm:text-lg">
              Buy, sell and bid on the cars you love. Every listing gets an AI price check, so you know a great
              deal when you see one.
            </p>
          </div>

          <div className="relative -mr-4 sm:mr-0">
            <div aria-hidden className="absolute -bottom-10 left-1/2 h-14 w-[300vw] -translate-x-1/2 bg-navy-soft">
              <div className="absolute inset-x-0 bottom-3 h-1 bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.4)_0_56px,transparent_56px_120px)]" />
            </div>
            <HeroCar type={car} />
          </div>
        </div>

        <div className="container-page absolute inset-x-0 bottom-20 z-10 lg:bottom-24">
          <div className="flex gap-1 overflow-x-auto lg:justify-end" role="group" aria-label="Pick a body type">
            {DRAWN.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={body === t}
                onClick={() => {
                  setTab("buy");
                  pickBody(body === t ? "" : t);
                }}
                className={clsx(
                  "relative shrink-0 rounded-full px-3 py-2 text-sm font-semibold transition-colors",
                  body === t ? "text-on-accent" : "text-white/80 hover:text-white",
                )}
              >
                {body === t && (
                  <motion.span layoutId="hero-body-pill" className="absolute inset-0 rounded-full bg-accent" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
                )}
                <span className="relative">{labelFor(BODY_OPTIONS, t)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Search panel, overlapping the bottom of the hero like a booking widget. */}
      <div className="container-page relative z-10 -mt-16">
        <div>
          <div className="flex gap-1" role="tablist" aria-label="What do you want to do?">
            {TABS.map(({ id, label, short, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`hero-tab-${id}`}
                aria-selected={tab === id}
                aria-controls={`hero-panel-${id}`}
                onClick={() => setTab(id)}
                className={clsx(
                  "flex items-center gap-2 rounded-t-xl px-4 py-3 text-sm font-semibold transition-colors",
                  tab === id ? "bg-surface text-fg shadow-card" : "bg-navy-soft text-white/75 hover:text-white",
                )}
              >
                <Icon className={clsx("h-4 w-4", tab === id && "text-ink dark:text-accent")} aria-hidden />
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">{short}</span>
              </button>
            ))}
          </div>

          <div
            className="rounded-b-2xl rounded-tr-2xl border border-line bg-surface p-5 shadow-lift"
            role="tabpanel"
            id={`hero-panel-${tab}`}
            aria-labelledby={`hero-tab-${tab}`}
          >
            {tab === "buy" && (
              <form onSubmit={onSubmit} role="search" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr_auto] lg:items-end">
                <div>
                  <label htmlFor="hero-q" className={labelClass}>Make or model</label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                    <input
                      id="hero-q"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      maxLength={80}
                      placeholder="BMW M3, Swift, Creta…"
                      className={clsx(fieldClass, "pl-9")}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="hero-body" className={labelClass}>Body type</label>
                  <select id="hero-body" value={body} onChange={(e) => pickBody(e.target.value)} className={fieldClass}>
                    <option value="">Any body</option>
                    {BODY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="hero-fuel" className={labelClass}>Fuel</label>
                  <select id="hero-fuel" value={fuel} onChange={(e) => setFuel(e.target.value)} className={fieldClass}>
                    <option value="">Any fuel</option>
                    {FUEL_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="hero-price" className={labelClass}>Budget</label>
                  <select id="hero-price" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className={fieldClass}>
                    {PRICE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <button
                  type="submit"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-accent px-7 font-bold text-on-accent transition-shadow hover:shadow-glow sm:col-span-2 lg:col-span-1"
                >
                  <Search className="h-4 w-4" aria-hidden /> Search cars
                </button>
              </form>
            )}

            {tab === "auction" && (
              <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <p className="font-display text-lg font-bold">Bid live, win fair.</p>
                  <p className="mt-1 text-sm text-muted">
                    Real-time bidding with live countdowns. A late bid extends the clock, so nobody gets sniped.
                  </p>
                </div>
                <Link
                  href="/auctions"
                  className="inline-flex h-12 shrink-0 items-center gap-2 rounded-lg bg-accent px-7 font-bold text-on-accent transition-shadow hover:shadow-glow"
                >
                  <Gavel className="h-4 w-4" aria-hidden /> Browse auctions
                </Link>
              </div>
            )}

            {tab === "sell" && (
              <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <p className="font-display text-lg font-bold">Know your price, then list in minutes.</p>
                  <p className="mt-1 text-sm text-muted">
                    Get a free AI estimate, add up to 10 photos and choose a fixed price or an auction.
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Link
                    href="/price-check"
                    className="inline-flex h-12 items-center gap-2 rounded-lg border border-line px-5 font-semibold hover:border-accent"
                  >
                    <Gauge className="h-4 w-4" aria-hidden /> Check my price
                  </Link>
                  <Link
                    href="/sell"
                    className="inline-flex h-12 items-center gap-2 rounded-lg bg-accent px-6 font-bold text-on-accent transition-shadow hover:shadow-glow"
                  >
                    <Tag className="h-4 w-4" aria-hidden /> List my car
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
