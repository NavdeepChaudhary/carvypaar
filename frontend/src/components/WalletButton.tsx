"use client";

import { Coins } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/context/AuthContext";
import { formatNumber, formatPrice } from "@/lib/format";
import type { Wallet } from "@/lib/types";
import { WALLET_CHANGED_EVENT, pointsToRupees, walletApi } from "@/lib/wallet";

/** 50000 -> "50K", 47500 -> "47.5K", 900 -> "900". */
function compact(points: number): string {
  if (points < 1000) return String(points);
  const k = points / 1000;
  return `${k >= 100 ? Math.floor(k) : Math.floor(k * 10) / 10}K`;
}

/**
 * The signed-in user's loyalty points, linking to My garage → Wallet.
 * "bar": compact button for the top bar (hidden on phones, where it doesn't fit);
 * "menu": full-width row for the mobile menu.
 */
export function WalletButton({ variant = "bar" }: { variant?: "bar" | "menu" }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const [wallet, setWallet] = useState<Wallet | null>(null);

  const load = useCallback(() => {
    walletApi.get().then(setWallet).catch(() => undefined);
  }, []);

  // Refresh on sign-in, on every page change, when the tab regains focus, and right after
  // points are held, returned or used (the offer form and auction panel announce it).
  useEffect(() => {
    if (!user) {
      setWallet(null);
      return;
    }
    load();
  }, [user, pathname, load]);

  useEffect(() => {
    if (!user) return;
    const onFocus = () => document.visibilityState === "visible" && load();
    window.addEventListener(WALLET_CHANGED_EVENT, load);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener(WALLET_CHANGED_EVENT, load);
      window.removeEventListener("focus", onFocus);
    };
  }, [user, load]);

  if (!user) return null;
  const label = wallet
    ? `Wallet: ${formatNumber(wallet.balance)} points (${formatPrice(pointsToRupees(wallet.balance, wallet))})`
    : "Wallet";

  if (variant === "menu") {
    return (
      <Link
        href="/garage?tab=wallet"
        className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-base font-semibold hover:bg-elevated"
      >
        <Coins className="h-5 w-5 text-ink" aria-hidden />
        <span>Wallet</span>
        {wallet && (
          <span className="ml-auto text-sm font-bold tabular-nums text-ink">
            {formatNumber(wallet.balance)} points · {formatPrice(pointsToRupees(wallet.balance, wallet))}
          </span>
        )}
      </Link>
    );
  }

  return (
    <Link
      href="/garage?tab=wallet"
      title={label}
      aria-label={label}
      className="hidden h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border border-line px-2.5 text-sm font-bold hover:border-accent hover:text-ink sm:flex"
    >
      <Coins className="h-4 w-4 text-ink" aria-hidden />
      <span className="tabular-nums">{wallet ? compact(wallet.balance) : "…"}</span>
    </Link>
  );
}
