import type { Metadata } from "next";

import CarsPage from "./CarsPage";

export const metadata: Metadata = {
  title: "Used cars for sale",
  description: "Search used cars across India by make, budget, fuel and city. Every listing gets an AI price check.",
};

export default function Page() {
  return <CarsPage />;
}
