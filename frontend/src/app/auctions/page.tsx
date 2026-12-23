import type { Metadata } from "next";

import AuctionsPage from "./AuctionsPage";

export const metadata: Metadata = {
  title: "Online used car auctions",
  description: "Bid on used cars in live online auctions, with countdowns and last-second bid protection.",
  alternates: { canonical: "/auctions" },
};

export default function Page() {
  return <AuctionsPage />;
}
