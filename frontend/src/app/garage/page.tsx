import type { Metadata } from "next";

import GaragePage from "./GaragePage";

export const metadata: Metadata = {
  title: "My garage",
  robots: { index: false },
};

export default function Page() {
  return <GaragePage />;
}
