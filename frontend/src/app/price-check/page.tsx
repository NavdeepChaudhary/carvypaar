import type { Metadata } from "next";

import PriceCheckPage from "./PriceCheckPage";

export const metadata: Metadata = {
  title: "What is my car worth? Free AI price check",
  description: "Get a free estimate of what a used car is worth in India, with a likely price range and the reasons behind it.",
  alternates: { canonical: "/price-check" },
};

export default function Page() {
  return <PriceCheckPage />;
}
