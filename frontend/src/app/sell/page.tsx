import type { Metadata } from "next";

import SellPage from "./SellPage";

export const metadata: Metadata = {
  title: "Sell your car",
  description: "List your car on CarVypaar at a fixed price or in a live auction.",
};

export default function Page() {
  return <SellPage />;
}
