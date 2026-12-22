import type { Metadata } from "next";

import ComparePage from "./ComparePage";

export const metadata: Metadata = {
  title: "Compare cars",
  description: "Compare used cars side by side: price, mileage, specs and monthly EMI.",
};

export default function Page() {
  return <ComparePage />;
}
