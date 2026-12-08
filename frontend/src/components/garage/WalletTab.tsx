"use client";

import { clsx } from "clsx";
import { ArrowDownLeft, ArrowUpRight, Coins, Gift, Lock, Undo2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatNumber, formatPrice, timeAgo } from "@/lib/format";
import type { LoyaltyEntry, LoyaltyKind, Wallet } from "@/lib/types";
import { walletApi } from "@/lib/wallet";

const KIND: Record<LoyaltyKind, { label: string; icon: typeof Gift }> = {
  welcome: { label: "Welcome bonus", icon: Gift },
  hold: { label: "On hold for an offer", icon: Lock },
  refund: { label: "Returned", icon: Undo2 },
  redeem: { label: "Used on a car", icon: ArrowUpRight },
};

function entryLink(e: LoyaltyEntry): string | null {
  if (e.auction_id) return `/auctions/${e.auction_id}`;
  if (e.listing_id) return `/cars/${e.listing_id}`;
  return null;
}

/** Loyalty points: balance, what they're worth, how to use them, and the history. */
export function WalletTab() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    walletApi.get().then(setWallet).catch(() => setFailed(true));
  }, []);

  if (failed) return <EmptyState icon={Coins} title="Wallet unavailable" body="Couldn't load your points. Try again in a moment." />;
  if (!wallet) return <Skeleton className="h-96 rounded-2xl" />;

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <div className="space-y-4">
        <div className="relative overflow-hidden rounded-2xl border border-accent/40 bg-gradient-to-br from-accent/20 via-surface to-surface p-6">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-ink">
            <Coins className="h-4 w-4" aria-hidden /> Loyalty points
          </p>
          <p className="mt-3 font-display text-4xl font-extrabold tabular-nums">{formatNumber(wallet.balance)}</p>
          <p className="mt-1 text-sm text-muted">
            Worth <strong className="text-fg">{formatPrice(wallet.rupee_value)}</strong> off your next car
          </p>
        </div>
        <div className="glass space-y-2 rounded-2xl p-5 text-sm">
          <p className="font-semibold">How points work</p>
          <ul className="list-disc space-y-1.5 pl-5 text-muted">
            <li>
              {formatNumber(wallet.step_points)} points = {formatPrice(wallet.step_rupees)} off a car, used in steps of{" "}
              {formatNumber(wallet.step_points)}.
            </li>
            <li>Use them when you make an offer, or after you win an auction (within 7 days).</li>
            <li>Points on an offer are held until the seller decides, and come back if it doesn&apos;t go through.</li>
            <li>The seller still gets the full price: CarVypaar pays the points part.</li>
            {wallet.max_commission_share > 0 && (
              <li>
                On any one car, points can cover up to {Math.round(wallet.commission_pct * wallet.max_commission_share * 10) / 10}% of
                its price (for example {formatPrice((500_000 * wallet.commission_pct * wallet.max_commission_share) / 100)} on a{" "}
                {formatPrice(500_000)} car). Unused points stay for your next purchase.
              </li>
            )}
            <li>Points are only for buying a car on CarVypaar. They can&apos;t be withdrawn or exchanged for cash.</li>
          </ul>
          <Link href="/cars" className="inline-block pt-1 font-semibold text-ink hover:underline">
            Find a car →
          </Link>
        </div>
      </div>

      <div className="glass rounded-2xl">
        <p className="border-b border-line/60 p-4 font-semibold">History</p>
        {wallet.entries.length === 0 ? (
          <p className="p-6 text-sm text-muted">No activity yet.</p>
        ) : (
          <ul className="divide-y divide-line/60">
            {wallet.entries.map((e) => {
              const { label, icon: Icon } = KIND[e.kind] ?? { label: e.kind, icon: ArrowDownLeft };
              const href = entryLink(e);
              const credit = e.points > 0;
              return (
                <li key={e.id} className="flex items-center gap-3 p-4">
                  <span
                    className={clsx(
                      "grid h-9 w-9 shrink-0 place-items-center rounded-xl",
                      credit ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-accent/15 text-ink",
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {href ? (
                        <Link href={href} className="hover:underline">
                          {e.description}
                        </Link>
                      ) : (
                        e.description
                      )}
                    </p>
                    <p className="text-xs text-muted">
                      {label} · {timeAgo(e.created_at)}
                    </p>
                  </div>
                  <span
                    className={clsx(
                      "whitespace-nowrap text-sm font-bold tabular-nums",
                      credit ? "text-emerald-600 dark:text-emerald-400" : "text-fg",
                    )}
                  >
                    {credit ? "+" : "−"}
                    {formatNumber(Math.abs(e.points))}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
