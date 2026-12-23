import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { formatPrice } from "@/lib/format";
import { BODY_LANDINGS, CITY_LANDINGS, LANDINGS, findLanding, landingBrowseHref, landingPath, landingTitle } from "@/lib/landing";
import { breadcrumbJsonLd, itemListJsonLd, jsonLdString } from "@/lib/seo";
import { searchListings } from "@/lib/server-api";

import { LandingCars } from "./LandingCars";

type Props = { params: Promise<{ slug: string }> };

export const revalidate = 1800; // new cars appear within half an hour
export const dynamicParams = false; // any other address is a real 404

export function generateStaticParams() {
  return LANDINGS.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const landing = findLanding((await params).slug);
  if (!landing) return {};
  const cars = await searchListings(landing.filter);
  const title = landingTitle(landing);
  return {
    title,
    description: landing.intro.length > 158 ? `${landing.intro.slice(0, 157).trimEnd()}…` : landing.intro,
    alternates: { canonical: landingPath(landing) },
    // Nothing for sale here yet: keep the page usable, but out of search results until there is.
    robots: cars?.total === 0 ? { index: false, follow: true } : undefined,
    openGraph: { type: "website", siteName: "CarVypaar", title: `${title} | CarVypaar`, description: landing.intro, url: landingPath(landing) },
  };
}

export default async function UsedCarsPage({ params }: Props) {
  const landing = findLanding((await params).slug);
  if (!landing) notFound();
  const cars = await searchListings(landing.filter);
  const title = landingTitle(landing);
  const prices = cars?.items.map((c) => Number(c.price)).filter(Boolean) ?? [];
  const lowest = prices.length ? formatPrice(Math.min(...prices)) : null;
  const others = [...CITY_LANDINGS, ...BODY_LANDINGS].filter((l) => l.slug !== landing.slug);
  const structured = [
    breadcrumbJsonLd([["Home", "/"], ["Used cars", "/cars"], [title, landingPath(landing)]]),
    ...(cars?.items.length ? [itemListJsonLd(title, cars.items)] : []),
  ];

  return (
    <div className="container-page pb-20 pt-10">
      {structured.map((data, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(data) }} />
      ))}
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <ol className="flex flex-wrap gap-2">
          <li><Link href="/" className="hover:text-fg">Home</Link></li>
          <li aria-hidden>/</li>
          <li><Link href="/cars" className="hover:text-fg">Used cars</Link></li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="text-fg">{title}</li>
        </ol>
      </nav>

      <h1 className="mt-4 font-display text-3xl font-extrabold sm:text-4xl">{title}</h1>
      <p className="mt-3 max-w-2xl leading-relaxed text-muted">{landing.intro}</p>
      {cars && cars.total > 0 && (
        <p className="mt-3 text-sm font-semibold">
          {cars.total === 1 ? "1 car for sale" : `${cars.total} cars for sale`}
          {cars.total > 1 && cars.pages === 1 && lowest && `, from ${lowest}`}
        </p>
      )}

      <div className="mt-8"><LandingCars filter={landing.filter} initial={cars?.items ?? null} /></div>
      <Link href={landingBrowseHref(landing)} className="mt-6 inline-block font-semibold text-ink underline underline-offset-4">
        Filter these cars by price, fuel and more
      </Link>

      <section className="mt-16 max-w-3xl" aria-labelledby="tips-heading">
        <h2 id="tips-heading" className="section-title">{landing.kind === "city" ? `Buying a used car in ${landing.name}` : `What to check on used ${landing.name}`}</h2>
        <div className="mt-6 space-y-6">
          {landing.tips.map((t) => (
            <div key={t.title}>
              <h3 className="font-display text-lg font-bold">{t.title}</h3>
              <p className="mt-1 leading-relaxed text-muted">{t.body}</p>
            </div>
          ))}
          <div>
            <h3 className="font-display text-lg font-bold">Papers to see before you pay</h3>
            <p className="mt-1 leading-relaxed text-muted">
              Ask for the registration certificate (RC), valid insurance, a PUC certificate and service records. If the car had a loan,
              ask for the bank&apos;s no-dues letter. Not sure about the price?{" "}
              <Link href="/price-check" className="font-semibold text-ink underline underline-offset-2">Check what the car is worth</Link> for free.
            </p>
          </div>
        </div>
      </section>

      <nav className="mt-16" aria-label="More used cars">
        <h2 className="font-display text-lg font-bold">More used cars</h2>
        <ul className="mt-4 flex flex-wrap gap-2">
          {others.map((l) => (
            <li key={l.slug}>
              <Link href={landingPath(l)} className="block rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold hover:border-accent">
                {landingTitle(l)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
