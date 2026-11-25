/**
 * Indian-style number formatting, written by hand because React Native's Hermes engine
 * doesn't reliably ship every Intl locale (en-IN grouping, RelativeTimeFormat).
 */

/** 5800000 -> "58,00,000" (lakh/crore grouping). */
export function formatNumber(n: number): string {
  const negative = n < 0;
  const [int, frac] = Math.abs(Math.round(n * 100) / 100).toString().split(".");
  let grouped = int;
  if (int.length > 3) {
    const last3 = int.slice(-3);
    const rest = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
    grouped = `${rest},${last3}`;
  }
  return `${negative ? "-" : ""}${grouped}${frac ? `.${frac}` : ""}`;
}

/** ₹58,00,000 */
export function formatPrice(value: number): string {
  return `₹${formatNumber(Math.round(value))}`;
}

/** Compact Indian notation: ₹58 L, ₹1.9 Cr */
export function formatPriceShort(value: number): string {
  if (value >= 1e7) return `₹${trim(value / 1e7)} Cr`;
  if (value >= 1e5) return `₹${trim(value / 1e5)} L`;
  return formatPrice(value);
}

function trim(n: number): string {
  return n.toFixed(n >= 100 ? 0 : n >= 10 ? 1 : 2).replace(/\.?0+$/, "");
}

export function formatKm(km: number): string {
  return `${formatNumber(km)} km`;
}

/** Parse an ISO timestamp from the API as UTC even if the offset is missing. */
export function parseUtc(iso: string): number {
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`).getTime();
}

/** "3 days ago" */
export function timeAgo(iso: string): string {
  const seconds = Math.round((Date.now() - parseUtc(iso)) / 1000);
  const units: [string, number][] = [
    ["year", 31536000], ["month", 2592000], ["week", 604800], ["day", 86400], ["hour", 3600], ["minute", 60],
  ];
  for (const [unit, size] of units) {
    if (seconds >= size) {
      const n = Math.floor(seconds / size);
      return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
    }
  }
  return "just now";
}

/** "2d 4h", "13m 05s" */
export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${m}m ${String(sec).padStart(2, "0")}s`;
}
