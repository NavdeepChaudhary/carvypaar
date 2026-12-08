"use client";

import { Coins } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/Button";
import { PointsPicker } from "@/components/wallet/PointsPicker";
import { ApiError } from "@/lib/api";
import { auctionsApi } from "@/lib/auctions";
import { formatNumber, formatPrice } from "@/lib/format";
import type { AuctionState, Wallet } from "@/lib/types";
import { announceWalletChange, pointsToRupees, walletApi } from "@/lib/wallet";

/** Shown to the winner of an ended auction: apply loyalty points to the car, once. */
export function WinnerPoints({ auction }: { auction: AuctionState }) {
  const [used, setUsed] = useState(auction.winner_points_used);
  const [points, setPoints] = useState(0);
  const [saving, setSaving] = useState(false);
  const [rate, setRate] = useState<Pick<Wallet, "step_points" | "step_rupees"> | null>(null);
  const price = auction.final_price ?? 0;

  useEffect(() => {
    if (used > 0) walletApi.get().then(setRate).catch(() => undefined);
  }, [used]);

  if (used > 0) {
    if (!rate) return null;
    const discount = pointsToRupees(used, rate);
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm">
        <Coins className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
        <p>
          You used <strong>{formatNumber(used)} points</strong> on this car. Pay the seller{" "}
          <strong>{formatPrice(price - discount)}</strong>; CarVypaar pays the other {formatPrice(discount)}.
        </p>
      </div>
    );
  }

  const apply = async () => {
    if (!points) return;
    setSaving(true);
    try {
      const state = await auctionsApi.usePoints(auction.id, points);
      setUsed(state.winner_points_used);
      announceWalletChange();
      toast.success("Points applied! The seller has been told CarVypaar covers that part.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't apply your points");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <PointsPicker price={price} value={points} onChange={setPoints} />
      {points > 0 && (
        <Button type="button" className="w-full" loading={saving} onClick={apply}>
          Use {formatNumber(points)} points on this car
        </Button>
      )}
    </div>
  );
}
