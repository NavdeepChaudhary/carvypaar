/** Typed wrappers around the test drive endpoints. */
import { apiFetch } from "./api";
import type { TestDrive } from "./types";

export const testDrivesApi = {
  book: (listingId: number, data: { scheduled_at: string; phone: string; note?: string }) =>
    apiFetch<TestDrive>(`/api/listings/${listingId}/test-drives`, { method: "POST", body: data }),
  list: (box: "received" | "sent") => apiFetch<TestDrive[]>(`/api/test-drives?box=${box}`),
  setStatus: (id: number, status: "confirmed" | "declined" | "cancelled", sellerNote?: string) =>
    apiFetch<TestDrive>(`/api/test-drives/${id}`, { method: "PATCH", body: { status, seller_note: sellerNote } }),
};

/** "Sat 13 Dec, 11:30 am" in the viewer's own time zone. */
export function formatSlot(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  });
}

/** Indian mobile numbers -> the digits wa.me / tel: links expect (country code included). */
export function phoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `91${digits.slice(1)}`;
  return digits;
}

export function whatsappLink(phone: string, text: string): string {
  return `https://wa.me/${phoneDigits(phone)}?text=${encodeURIComponent(text)}`;
}
