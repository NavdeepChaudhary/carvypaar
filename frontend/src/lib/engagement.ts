/** Saved searches, similar cars, reports, featuring, inspections and the leads export. */
import { API_URL, ApiError, apiFetch, extractMessage, getAccessToken, refreshSession } from "./api";
import { toQueryString } from "./listings";
import type {
  AdminReportRow,
  Inspection,
  InspectionVerdict,
  ListingCard,
  ListingDetail,
  Page,
  ReportReason,
  SavedSearch,
} from "./types";

export const engagementApi = {
  savedSearches: () => apiFetch<SavedSearch[]>("/api/saved-searches"),
  saveSearch: (filters: Record<string, string>, name?: string) =>
    apiFetch<SavedSearch>("/api/saved-searches", { method: "POST", body: { filters, name } }),
  deleteSearch: (id: number) => apiFetch<void>(`/api/saved-searches/${id}`, { method: "DELETE" }),

  similar: (listingId: number) => apiFetch<ListingCard[]>(`/api/listings/${listingId}/similar`),
  recentlyViewed: (ids: number[]) =>
    apiFetch<Page<ListingCard>>(`/api/listings${toQueryString({ ids: ids.join(","), page_size: 12 })}`),

  report: (listingId: number, reason: ReportReason, details: string) =>
    apiFetch<{ id: number }>(`/api/listings/${listingId}/report`, { method: "POST", body: { reason, details } }),

  feature: (listingId: number, days = 7) =>
    apiFetch<ListingDetail>(`/api/listings/${listingId}/feature`, { method: "POST", body: { days } }),
  unfeature: (listingId: number) => apiFetch<ListingDetail>(`/api/listings/${listingId}/feature`, { method: "DELETE" }),

  adminReports: (status: "open" | "resolved" | "dismissed" | "all", page: number) =>
    apiFetch<Page<AdminReportRow>>(`/api/admin/reports${toQueryString({ status, page })}`),
  resolveReport: (id: number, status: "resolved" | "dismissed", resolution: string) =>
    apiFetch<void>(`/api/admin/reports/${id}`, { method: "POST", body: { status, resolution } }),
  saveInspection: (listingId: number, data: { score: number; checklist: Record<string, InspectionVerdict>; notes: string }) =>
    apiFetch<Inspection>(`/api/admin/listings/${listingId}/inspection`, { method: "PUT", body: data }),
  deleteInspection: (listingId: number) =>
    apiFetch<void>(`/api/admin/listings/${listingId}/inspection`, { method: "DELETE" }),
};

/** Download the dealer's leads as a CSV file (an authenticated download, so not a plain link). */
export async function downloadLeadsCsv(): Promise<void> {
  const get = () =>
    fetch(`${API_URL}/api/dealers/me/leads.csv`, {
      credentials: "include",
      headers: getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {},
    });
  let res = await get();
  if (res.status === 401 && (await refreshSession())) res = await get();
  if (!res.ok) {
    let body: unknown = null;
    try { body = await res.json(); } catch { /* not JSON */ }
    throw new ApiError(extractMessage(body, "Couldn't download your leads"), res.status);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: `carvypaar-leads-${new Date().toISOString().slice(0, 10)}.csv` });
  a.click();
  URL.revokeObjectURL(url);
}

export const INSPECTION_AREAS: { id: string; label: string }[] = [
  { id: "engine", label: "Engine" },
  { id: "transmission", label: "Gearbox" },
  { id: "brakes", label: "Brakes" },
  { id: "suspension", label: "Suspension" },
  { id: "tyres", label: "Tyres" },
  { id: "body_paint", label: "Body & paint" },
  { id: "interior", label: "Interior" },
  { id: "electricals", label: "Electricals" },
  { id: "documents", label: "Documents" },
];

export const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: "scam", label: "Looks like a scam (asks for advance payment, fake seller)" },
  { id: "wrong_details", label: "Details or photos don't match the car" },
  { id: "sold", label: "Already sold" },
  { id: "duplicate", label: "Duplicate listing" },
  { id: "offensive", label: "Offensive content" },
  { id: "other", label: "Something else" },
];

// ---------------------------------------------------------------- recently viewed (this browser)
const RECENT_KEY = "cv_recent";
const MAX_RECENT = 12;

export function rememberViewed(id: number): void {
  try {
    const ids = readRecent().filter((x) => x !== id);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...ids].slice(0, MAX_RECENT)));
  } catch { /* storage full or blocked: not important */ }
}

export function readRecent(): number[] {
  if (typeof window === "undefined") return [];
  try {
    const ids = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(ids) ? ids.filter((n) => Number.isInteger(n) && n > 0).slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}
