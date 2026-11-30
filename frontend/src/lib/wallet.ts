/** Loyalty wallet: 1,000 points = ₹100 off a car, usable only on a purchase (no cash-out). */
import { apiFetch } from "./api";
import type { Wallet } from "./types";

export const walletApi = {
  get: () => apiFetch<Wallet>("/api/users/me/wallet"),
};

/** Rupee value of a number of points, using the wallet's own rate. */
export function pointsToRupees(points: number, wallet: Pick<Wallet, "step_points" | "step_rupees">): number {
  return (points * wallet.step_rupees) / wallet.step_points;
}

/** The point amounts a buyer can pick: 0, then whole steps up to `max`. */
export function pointSteps(max: number, stepPoints: number): number[] {
  const steps = [0];
  for (let p = stepPoints; p <= max; p += stepPoints) steps.push(p);
  return steps;
}

/**
 * Most points usable on a car at `price` (whole steps): under the price itself, and worth at most
 * `max_commission_share` of CarVypaar's commission on it. Mirrors the API's own check.
 */
export function maxPointsForPrice(
  price: number,
  wallet: Pick<Wallet, "step_points" | "step_rupees" | "commission_pct" | "max_commission_share">,
): number {
  if (price <= 0) return 0;
  const step = wallet.step_points;
  let maxRupees = price - 1;
  if (wallet.max_commission_share > 0) {
    maxRupees = Math.min(maxRupees, (price * wallet.commission_pct * wallet.max_commission_share) / 100);
  }
  return Math.floor(maxRupees / wallet.step_rupees) * step;
}

/** Fired on window after points are held, returned or used, so the navbar balance refreshes. */
export const WALLET_CHANGED_EVENT = "cv:wallet-changed";

export function announceWalletChange(): void {
  window.dispatchEvent(new Event(WALLET_CHANGED_EVENT));
}
