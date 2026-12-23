import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { breadcrumbJsonLd, jsonLdString, listingIntro, listingJsonLd, listingMetadata } from "@/lib/seo";
import { getListing, listingIsMissing } from "@/lib/server-api";

import CarDetail from "./CarDetail";

type Props = { params: Promise<{ id: string }> };

// A static export (the GitHub Pages preview) must know every URL at build time, but listing ids
// only exist in the database. One placeholder keeps the route buildable there; normal
// deployments render any id on demand. The car UI itself is a client component.
export function generateStaticParams() {
  return process.env.GITHUB_PAGES === "true" ? [{ id: "0" }] : [];
}

/** Title, description and share preview (the car's photo) for this listing. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const listing = await getListing(id);
  return listing ? listingMetadata(listing, `/cars/${id}`) : { title: "Car for sale" };
}

/** schema.org data for search engines. Streamed in, so a slow backend never delays the page. */
async function StructuredData({ id }: { id: string }) {
  const listing = await getListing(id);
  if (!listing || listing.status !== "active") return null;
  const path = `/cars/${id}`;
  const trail = breadcrumbJsonLd([["Home", "/"], ["Used cars", "/cars"], [`${listing.year} ${listing.make} ${listing.model}`, path]]);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(listingJsonLd(listing, path)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(trail) }} />
    </>
  );
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  if (await listingIsMissing(id)) notFound(); // a real 404 for search engines; see not-found.tsx
  const listing = await getListing(id); // the same cached answer, so no extra wait
  return (
    <>
      <Suspense fallback={null}>
        <StructuredData id={id} />
      </Suspense>
      <CarDetail intro={listing?.status === "active" ? listingIntro(listing) : null} />
    </>
  );
}
