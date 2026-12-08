import { BadgeCheck, Camera, Gauge, Gavel, Handshake, ShieldCheck, Timer, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { ContactLine } from "@/components/LegalPage";
import { DealerDirectory } from "@/components/dealers/DealerDirectory";

export const metadata: Metadata = {
  title: "For dealers",
  description:
    "List your used cars on CarVypaar for free. Every car gets an AI price check that builds buyer trust, and live auctions help you sell slow-moving stock fast.",
  alternates: { canonical: "/dealers" },
};

const BENEFITS: { icon: ReactNode; title: string; body: string }[] = [
  {
    icon: <Gauge className="h-6 w-6" aria-hidden />,
    title: "An AI price badge that builds trust",
    body: "Every fixed-price car gets an independent AI estimate. Fairly priced cars show a \"Fair price\" or \"Great deal\" badge, so buyers trust your price and haggle less.",
  },
  {
    icon: <Gavel className="h-6 w-6" aria-hidden />,
    title: "Live auctions for slow-moving stock",
    body: "Turn any listing into a live auction. Bidders compete in real time, late bids extend the clock, and a secret reserve price means you never sell below your minimum.",
  },
  {
    icon: <BadgeCheck className="h-6 w-6" aria-hidden />,
    title: "Free to list",
    body: "Creating a seller account, listing cars and running auctions cost nothing. Buyers pay you directly; CarVypaar never holds your money.",
  },
  {
    icon: <UserPlus className="h-6 w-6" aria-hidden />,
    title: "A dealer account for your whole team",
    body: "Get a verified-dealer badge on every car, your own showroom page, a dashboard for all your stock, CSV bulk upload, and logins for your staff.",
  },
  {
    icon: <ShieldCheck className="h-6 w-6" aria-hidden />,
    title: "Reviewed, spam-free marketplace",
    body: "Our team reviews every listing before it goes live, so your cars sit next to genuine listings, not scams.",
  },
];

const STEPS: { icon: ReactNode; title: string; body: string }[] = [
  {
    icon: <UserPlus className="h-5 w-5" aria-hidden />,
    title: "Open a dealer account",
    body: "Sign up with email or Google and apply with your showroom details. We verify your business, usually within a working day.",
  },
  {
    icon: <Camera className="h-5 w-5" aria-hidden />,
    title: "List your cars",
    body: "Add the details and up to 10 photos per car. The AI suggests a fair price as you type.",
  },
  {
    icon: <Timer className="h-5 w-5" aria-hidden />,
    title: "Go live",
    body: "After a quick review your car is visible to every buyer. Or start an auction with your own starting price, increment, reserve and end time.",
  },
  {
    icon: <Handshake className="h-5 w-5" aria-hidden />,
    title: "Close the deal",
    body: "Buyers message you or make offers, and you're notified instantly when someone bids or an auction ends.",
  },
];

const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: "What does it cost?",
    a: "Listing cars and running auctions are free. There's no subscription and no payment details needed.",
  },
  {
    q: "Can my staff use the same account?",
    a: "Yes. Once your dealership is approved, invite your team by email from the dealer portal. Everyone on the team can add, edit and sell your cars and reply to offers; only you manage the team and business details.",
  },
  {
    q: "Can I upload all my stock at once?",
    a: "Yes. The dealer portal takes a CSV of up to 200 cars at a time. Download the template, fill it in from your spreadsheet, and we check every row before anything is added.",
  },
  {
    q: "How do buyers pay?",
    a: "Directly to you, the way you already do. CarVypaar connects you with the buyer; it doesn't handle payments.",
  },
  {
    q: "How does an auction work?",
    a: (
      <>
        You choose a starting price, a minimum bid increment, an optional secret reserve and the end time. Bids made in
        the last two minutes extend the auction, so nobody can snipe it. If the reserve isn't met, the car simply goes
        back to being a normal listing. Full details are in the{" "}
        <Link href="/auction-rules" className="font-medium text-accent hover:underline">
          auction rules
        </Link>
        .
      </>
    ),
  },
  {
    q: "What photos can I upload?",
    a: "Up to 10 JPEG, PNG or WebP photos per car, 8 MB each. The first photo is the cover. With three or more photos taken around the car, buyers also get a 360° spin view.",
  },
  {
    q: "Can I see what my stock is worth first?",
    a: (
      <>
        Yes. The{" "}
        <Link href="/price-check" className="font-medium text-accent hover:underline">
          AI price check
        </Link>{" "}
        is free and needs no account.
      </>
    ),
  },
];

export default function DealersPage() {
  return (
    <div className="container-page py-14">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-line/60 bg-gradient-to-br from-accent/15 via-surface to-neon/10 p-8 sm:p-12">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-ink">For dealers</p>
        <h1 className="mt-3 max-w-2xl font-display text-3xl font-extrabold uppercase leading-tight sm:text-5xl">
          Sell more cars, faster
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">
          List your used cars on CarVypaar for free. An independent AI price check builds buyer trust, and live
          auctions help you clear slow-moving stock in days.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/dealer" className="rounded-xl bg-accent px-6 py-3 font-semibold text-on-accent hover:shadow-glow">
            Open a dealer account
          </Link>
          <a href="#showrooms" className="rounded-xl border border-line px-6 py-3 font-semibold hover:border-accent">
            Browse dealer showrooms
          </a>
          <Link href="/contact" className="rounded-xl border border-line px-6 py-3 font-semibold hover:border-accent">
            Talk to us
          </Link>
        </div>
      </section>

      {/* Verified dealers */}
      <section id="showrooms" className="mt-14 scroll-mt-24" aria-labelledby="showrooms-title">
        <h2 id="showrooms-title" className="font-display text-2xl font-bold uppercase">
          Verified dealer showrooms
        </h2>
        <p className="mt-2 max-w-2xl text-muted">Every dealer here has been checked by our team. Browse their stock or visit a showroom near you.</p>
        <div className="mt-6">
          <DealerDirectory />
        </div>
      </section>

      {/* Benefits */}
      <section className="mt-14" aria-labelledby="why">
        <h2 id="why" className="font-display text-2xl font-bold uppercase">
          Why dealers list with us
        </h2>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          {BENEFITS.map((b) => (
            <div key={b.title} className="rounded-2xl border border-line bg-surface p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent/15 text-ink">{b.icon}</div>
              <h3 className="mt-4 text-lg font-bold">{b.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{b.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="mt-14" aria-labelledby="how">
        <h2 id="how" className="font-display text-2xl font-bold uppercase">
          How it works
        </h2>
        <ol className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-2xl border border-line bg-surface p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-sm font-bold text-on-accent">
                  {i + 1}
                </span>
                <span className="text-ink">{s.icon}</span>
              </div>
              <h3 className="mt-4 font-bold">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* FAQ */}
      <section className="mt-14 max-w-3xl" aria-labelledby="faq">
        <h2 id="faq" className="font-display text-2xl font-bold uppercase">
          Questions dealers ask
        </h2>
        <div className="mt-6 divide-y divide-line rounded-2xl border border-line bg-surface">
          {FAQ.map((f) => (
            <details key={f.q} className="group p-5">
              <summary className="cursor-pointer list-none font-semibold marker:hidden">
                <span className="mr-2 inline-block text-accent transition-transform group-open:rotate-90" aria-hidden>
                  ›
                </span>
                {f.q}
              </summary>
              <div className="mt-3 pl-5 text-[15px] leading-relaxed text-muted">{f.a}</div>
            </details>
          ))}
        </div>
      </section>

      {/* Closing call to action */}
      <section className="mt-14 rounded-3xl border border-accent/40 bg-accent/10 p-8 text-center sm:p-10">
        <h2 className="font-display text-2xl font-bold uppercase sm:text-3xl">Ready to list your first car?</h2>
        <p className="mx-auto mt-3 max-w-xl text-muted">
          It takes about five minutes. Want help setting up your stock? <ContactLine />.
        </p>
        <Link
          href="/dealer"
          className="mt-6 inline-block rounded-xl bg-accent px-6 py-3 font-semibold text-on-accent hover:shadow-glow"
        >
          Open a dealer account
        </Link>
      </section>
    </div>
  );
}
