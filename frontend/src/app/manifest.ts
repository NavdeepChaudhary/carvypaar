import type { MetadataRoute } from "next";

import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

export const dynamic = "force-static";

/** Web app manifest: lets phones install CarVypaar to the home screen as an app (PWA). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: `${SITE_NAME}: Buy, sell & auction cars`,
    short_name: SITE_NAME,
    description: SITE_DESCRIPTION,
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    lang: "en-IN",
    categories: ["shopping", "business", "lifestyle"],
    background_color: "#0b1630",
    theme_color: "#0b1630",
    icons: [
      { src: "/brand/app-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/app-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/app-icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/brand/app-icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Long-press the app icon for these.
    shortcuts: [
      { name: "Buy a car", url: "/cars?source=pwa", icons: [{ src: "/brand/app-icon-192.png", sizes: "192x192" }] },
      { name: "Live auctions", url: "/auctions?source=pwa", icons: [{ src: "/brand/app-icon-192.png", sizes: "192x192" }] },
      { name: "Price check", url: "/price-check?source=pwa", icons: [{ src: "/brand/app-icon-192.png", sizes: "192x192" }] },
      { name: "My wallet", url: "/garage?tab=wallet&source=pwa", icons: [{ src: "/brand/app-icon-192.png", sizes: "192x192" }] },
    ],
  };
}
