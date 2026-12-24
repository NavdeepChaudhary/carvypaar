import type { Metadata } from "next";
import Link from "next/link";

import { PriceGuide } from "./PriceGuide";
import cars from "./data.json";

export const metadata: Metadata = {
  title: "Used car price guide",
  description: "What popular used cars were listed for in India: typical asking price and usual range by model.",
  alternates: { canonical: "/price-guide" },
};

export default function PriceGuidePage() {
  return (
    <div className="container-page py-14">
      <h1 className="font-display text-3xl font-bold sm:text-4xl">Used car price guide</h1>
      <p className="mt-4 max-w-2xl leading-relaxed text-muted">
        What popular used cars were listed for in India. These are past asking prices from a public dataset with cars up
        to model year 2024. They are not cars for sale on CarVypaar, and today&apos;s prices may differ.
      </p>
      <PriceGuide cars={cars} />
      <p className="mt-6 max-w-2xl text-sm leading-relaxed text-muted">
        Typical price is the middle asking price. The usual range covers the middle half of the cars, across all years
        and variants. We leave out models with fewer than 5 cars, and single years with fewer than 3. Prices based on only a
        few cars are a rough guide. Source: Used Cars Dataset by mrmars1010 on Kaggle.
      </p>
      <p className="mt-6">
        Want a figure for your own car?{" "}
        <Link href="/price-check" className="font-semibold text-ink underline underline-offset-2">
          Try the AI price check
        </Link>
      </p>
    </div>
  );
}
