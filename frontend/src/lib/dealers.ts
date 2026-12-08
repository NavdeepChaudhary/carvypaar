/** Typed wrappers around /api/dealers (dealer accounts) and /api/admin/dealers. */
import { apiFetch } from "./api";
import { toQueryString } from "./listings";
import type {
  AdminDealerRow,
  DealerDashboard,
  DealerImportResult,
  DealerListingRow,
  DealerMe,
  DealerReview,
  DealerReviewList,
  DealerTeam,
  Dealership,
  DealershipInput,
  DealershipPublic,
  DealershipStatus,
  ListingStatus,
  Page,
} from "./types";

export const dealersApi = {
  me: () => apiFetch<DealerMe>("/api/dealers/me"),
  apply: (data: DealershipInput) => apiFetch<Dealership>("/api/dealers/apply", { method: "POST", body: data }),
  update: (data: Partial<DealershipInput>) => apiFetch<Dealership>("/api/dealers/me", { method: "PATCH", body: data }),
  uploadLogo: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return apiFetch<Dealership>("/api/dealers/me/logo", { method: "POST", body: form });
  },
  dashboard: () => apiFetch<DealerDashboard>("/api/dealers/me/dashboard"),
  listings: (status?: ListingStatus) =>
    apiFetch<DealerListingRow[]>(`/api/dealers/me/listings${toQueryString({ status })}`),
  privateListings: () => apiFetch<{ count: number }>("/api/dealers/me/private-listings"),
  claimListings: () => apiFetch<{ moved: number }>("/api/dealers/me/claim-listings", { method: "POST" }),
  importCsv: (file: File, dryRun: boolean) => {
    const form = new FormData();
    form.append("file", file);
    return apiFetch<DealerImportResult>(`/api/dealers/me/import${toQueryString({ dry_run: String(dryRun) })}`, {
      method: "POST",
      body: form,
    });
  },

  team: () => apiFetch<DealerTeam>("/api/dealers/me/team"),
  invite: (email: string) =>
    apiFetch<DealerTeam["invites"][number]>("/api/dealers/me/invites", { method: "POST", body: { email } }),
  cancelInvite: (id: number) => apiFetch<void>(`/api/dealers/me/invites/${id}`, { method: "DELETE" }),
  removeMember: (userId: number) => apiFetch<void>(`/api/dealers/me/members/${userId}`, { method: "DELETE" }),
  leave: () => apiFetch<void>("/api/dealers/me/leave", { method: "POST" }),
  acceptInvite: (id: number) => apiFetch<Dealership>(`/api/dealers/invites/${id}/accept`, { method: "POST" }),
  declineInvite: (id: number) => apiFetch<void>(`/api/dealers/invites/${id}/decline`, { method: "POST" }),

  directory: (params: { q?: string; city?: string; page?: number }) =>
    apiFetch<Page<DealershipPublic>>(`/api/dealers${toQueryString(params)}`, { auth: false }),
  showroom: (slug: string) => apiFetch<DealershipPublic>(`/api/dealers/${encodeURIComponent(slug)}`, { auth: false }),

  reviews: (slug: string) => apiFetch<DealerReviewList>(`/api/dealers/${encodeURIComponent(slug)}/reviews`),
  saveReview: (slug: string, rating: number, comment: string) =>
    apiFetch<DealerReview>(`/api/dealers/${encodeURIComponent(slug)}/reviews`, { method: "PUT", body: { rating, comment } }),
  deleteReview: (slug: string) => apiFetch<void>(`/api/dealers/${encodeURIComponent(slug)}/reviews`, { method: "DELETE" }),
  replyToReview: (slug: string, id: number, reply: string) =>
    apiFetch<DealerReview>(`/api/dealers/${encodeURIComponent(slug)}/reviews/${id}/reply`, { method: "POST", body: { reply } }),
};

export const adminDealersApi = {
  list: (params: { status?: DealershipStatus | ""; q?: string; page: number }) =>
    apiFetch<Page<AdminDealerRow>>(`/api/admin/dealers${toQueryString(params)}`),
  approve: (id: number) => apiFetch<Dealership>(`/api/admin/dealers/${id}/approve`, { method: "POST" }),
  reject: (id: number, reason: string) =>
    apiFetch<Dealership>(`/api/admin/dealers/${id}/reject`, { method: "POST", body: { reason } }),
  suspend: (id: number, reason: string) =>
    apiFetch<Dealership>(`/api/admin/dealers/${id}/suspend`, { method: "POST", body: { reason } }),
};

/** Columns of the CSV bulk-upload template, with one example row. */
export const CSV_TEMPLATE = [
  "title,make,model,year,mileage,fuel_type,transmission,body_type,condition,color,location,price,description,features",
  '2021 Hyundai Creta SX,Hyundai,Creta,2021,32000,diesel,automatic,suv,excellent,White,Delhi,1450000,"Single owner, full service history",Sunroof;Cruise control',
].join("\n");

export const DEALER_STATUS_LABEL: Record<DealershipStatus, string> = {
  pending: "Under review",
  approved: "Verified dealer",
  rejected: "Not approved",
  suspended: "Suspended",
};
