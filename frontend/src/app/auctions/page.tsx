import type { Metadata } from "next";

import AuctionsPage from "./AuctionsPage";

export const metadata: Metadata = {
  title: "Live car auctions",
  description: "Bid on used cars in live online auctions, with countdowns and last-second bid protection.",
};

export default function Page() {
  return <AuctionsPage />;
}
