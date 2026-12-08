"use client";

import { Coins } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Select } from "@/components/ui/Select";
import { formatNumber, formatPrice } from "@/lib/format";
import type { Wallet } from "@/lib/types";
import { maxPointsForPrice, pointSteps, pointsToRupees, walletApi } from "@/lib/wallet";

/**
 * Lets a buyer apply loyalty points to a purchase, in whole steps (1,000 points = ₹100),
 * and spells out who pays what: the seller always gets `price`; CarVypaar pays the discount.
 * Renders nothing if the wallet can't be loaded or is empty.
 */
export function PointsPicker({
  price,
  value,
  onChange,
  extraAvailable = 0,
}: {
  /** The car's price for this purchase (the offer amount or the winning bid). */
  price: number;
  value: number;
  onChange: (points: number) => void;
  /** Points that free up as part of this action (e.g. held by an offer this one replaces). */
  extraAvailable?: number;
}) {
  const [wallet, setWallet] = useState<Wallet | null>(null);

  useEffect(() => {
    walletApi.get().then(setWallet).catch(() => setWallet(null));
  }, []);

  if (!wallet) return null;
  const available = wallet.balance + extraAvailable;
  const maxForCar = maxPointsForPrice(price, wallet);
  const capped = maxForCar < available;
  const steps = pointSteps(Math.min(available, maxForCar), wallet.step_points);
  if (available < wallet.step_points) {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-xs text-muted">
        <Coins className="h-4 w-4 text-ink" aria-hidden />
        You have {formatNumber(wallet.balance)} loyalty points.
      </p>
    );
  }

  const discount = pointsToRupees(value, wallet);
  return (
    <div className="space-y-2 rounded-2xl border border-accent/40 bg-accent/5 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Coins className="h-4 w-4 text-ink" aria-hidden />
        You have {formatNumber(available)} points (worth {formatPrice(pointsToRupees(available, wallet))})
      </p>
      <Select
        label="Use loyalty points"
        value={String(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        options={steps.map((p) => ({
          value: String(p),
          label: p === 0 ? "Don't use points" : `${formatNumber(p)} points = ${formatPrice(pointsToRupees(p, wallet))} off`,
        }))}
      />
      {capped && price > 0 && (
        <p className="text-xs text-muted">
          On this car you can use up to {formatNumber(maxForCar)} points ({formatPrice(pointsToRupees(maxForCar, wallet))}).
          The rest stays in your wallet for your next purchase.
        </p>
      )}
      {value > 0 && price > 0 ? (
        <p className="text-xs leading-relaxed text-muted">
          You pay the seller <strong className="text-fg">{formatPrice(price - discount)}</strong>. CarVypaar pays the other{" "}
          <strong className="text-fg">{formatPrice(discount)}</strong>, so the seller still receives the full{" "}
          {formatPrice(price)}.
        </p>
      ) : (
        <p className="text-xs text-muted">
          {formatNumber(wallet.step_points)} points = {formatPrice(wallet.step_rupees)} off. Points are only for buying a
          car and can&apos;t be withdrawn.{" "}
          <Link href="/garage?tab=wallet" className="font-medium text-ink hover:underline">
            Your wallet
          </Link>
        </p>
      )}
    </div>
  );
}
