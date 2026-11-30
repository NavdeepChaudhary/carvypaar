import { WifiOff } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "You're offline",
  robots: { index: false },
};

/** Shown by the service worker when the app is opened without a connection. */
export default function OfflinePage() {
  return (
    <div className="container-page flex min-h-[70vh] flex-col items-center justify-center py-16 text-center">
      <div className="grid h-16 w-16 place-items-center rounded-2xl bg-accent/10 text-ink">
        <WifiOff className="h-8 w-8" aria-hidden />
      </div>
      <h1 className="mt-6 font-display text-2xl font-bold uppercase">You&apos;re offline</h1>
      <p className="mt-2 max-w-md text-muted">
        CarVypaar needs an internet connection for live prices, bids and your wallet. Check your connection and try again.
      </p>
      {/* A plain link (not next/link) so it does a full reload once the connection is back. */}
      <a href="/" className="mt-8 rounded-xl bg-accent px-6 py-3 font-semibold text-on-accent hover:shadow-glow">
        Try again
      </a>
    </div>
  );
}
