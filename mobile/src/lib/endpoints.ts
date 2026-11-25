/** Typed wrappers around the endpoints the app uses (same contract as the web frontend). */
import { apiFetch } from "./api";
import type {
  AuctionCard,
  AuctionDetail,
  BidResult,
  ListingCard,
  ListingDetail,
  MakeModels,
  MyBid,
  Offer,
  Page,
  PricePrediction,
  PricePredictRequest,
  PublicStats,
  User,
  ProfileUpdate,
} from "./types";

export type Query = Record<string, string | number | undefined>;

export function toQueryString(params: Query): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "" && v !== null) parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  }
  return parts.length ? `?${parts.join("&")}` : "";
}

export const listingsApi = {
  search: (params: Query, signal?: AbortSignal) =>
    apiFetch<Page<ListingCard>>(`/api/listings${toQueryString(params)}`, { signal }),
  makes: () => apiFetch<MakeModels[]>("/api/listings/makes", { auth: false }),
  get: (id: number) => apiFetch<ListingDetail>(`/api/listings/${id}`),
  /** Count a view (once per device: the API keys it on its httpOnly `cv_device` cookie, which
   *  React Native's native cookie store keeps between launches). */
  recordView: (id: number) =>
    apiFetch<{ views_count: number; counted: boolean }>(`/api/listings/${id}/view`, { method: "POST" }),
  favorite: (id: number) => apiFetch<void>(`/api/listings/${id}/favorite`, { method: "POST" }),
  unfavorite: (id: number) => apiFetch<void>(`/api/listings/${id}/favorite`, { method: "DELETE" }),
  mine: () => apiFetch<ListingCard[]>("/api/users/me/listings"),
  favorites: () => apiFetch<ListingCard[]>("/api/users/me/favorites"),
  makeOffer: (id: number, amount: number, message?: string) =>
    apiFetch<Offer>(`/api/listings/${id}/offers`, { method: "POST", body: { amount, message } }),
};

export type AuctionTab = "live" | "upcoming" | "ended";

export const auctionsApi = {
  list: (tab: AuctionTab, page = 1, pageSize = 20) =>
    apiFetch<Page<AuctionCard>>(`/api/auctions?tab=${tab}&page=${page}&page_size=${pageSize}`),
  get: (id: number) => apiFetch<AuctionDetail>(`/api/auctions/${id}`),
  placeBid: (id: number, amount: number) =>
    apiFetch<BidResult>(`/api/auctions/${id}/bids`, { method: "POST", body: { amount } }),
  mine: () => apiFetch<MyBid[]>("/api/users/me/bids"),
};

export const priceApi = {
  predict: (data: PricePredictRequest, signal?: AbortSignal) =>
    apiFetch<PricePrediction>("/api/predict-price", { method: "POST", body: data, auth: false, signal }),
};

export const usersApi = {
  me: () => apiFetch<User>("/api/users/me"),
  update: (data: ProfileUpdate) => apiFetch<User>("/api/users/me", { method: "PATCH", body: data }),
};

export const statsApi = {
  public: () => apiFetch<PublicStats>("/api/stats", { auth: false }),
};
