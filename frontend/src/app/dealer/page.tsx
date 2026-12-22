import type { Metadata } from "next";

import DealerPortalPage from "./DealerPortalPage";

export const metadata: Metadata = {
  title: "Dealer portal",
  robots: { index: false },
};

export default function Page() {
  return <DealerPortalPage />;
}
