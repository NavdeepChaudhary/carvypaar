import type { Metadata } from "next";

import { getDealer } from "@/lib/server-api";
import { SITE_NAME } from "@/lib/site";

import Showroom from "./Showroom";

type Props = { params: Promise<{ slug: string }> };

// Static export (GitHub Pages preview) needs every URL at build time; one placeholder keeps the
// route buildable there. Normal deployments render any dealer on demand.
export function generateStaticParams() {
  return process.env.GITHUB_PAGES === "true" ? [{ slug: "preview" }] : [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const dealer = await getDealer(slug);
  if (!dealer) return { title: "Dealer showroom" };
  const title = `${dealer.name}, ${dealer.city}: verified car dealer`;
  const description = (dealer.description || `${dealer.active_cars} cars for sale at ${dealer.name}, ${dealer.address}.`).slice(0, 160);
  return {
    title,
    description,
    alternates: { canonical: `/dealers/${slug}` },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: `${title} | ${SITE_NAME}`,
      description,
      url: `/dealers/${slug}`,
      images: dealer.logo_url ? [{ url: dealer.logo_url, alt: dealer.name }] : undefined,
    },
  };
}

export default function Page() {
  return <Showroom />;
}
