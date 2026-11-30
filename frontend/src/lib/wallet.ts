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
