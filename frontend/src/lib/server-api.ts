/**
 * Server-side reads of public API data, for metadata, the sitemap and structured data.
 * Every call is cached for a while and gives up quickly: if the backend is slow or asleep,
 * pages fall back to the generic site metadata instead of waiting on it.
 */
import { IS_STATIC_EXPORT } from "./site";
import type { AuctionDetail, DealershipPublic, ListingCard, ListingDetail, Page } from "./types";

const API_BASE = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
const TIMEOUT_MS = 3000;

/** `missing` is true only when the API itself says "no such thing" (404). A slow, sleeping or
 *  broken API is not the same: the page must still load and let the browser try. */
interface Lookup<T> {
  data: T | null;
  missing: boolean;
}

async function lookup<T>(path: string, revalidate: number): Promise<Lookup<T>> {
  // Relative URLs can't be fetched on the server, and the static preview has no backend.
  if (IS_STATIC_EXPORT || !/^https?:\/\//.test(API_BASE)) return { data: null, missing: false };
  try {
    const res = await fetch(`${API_BASE}/api${path}`, {
      next: { revalidate },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: "application/json" },
    });
    return { data: res.ok ? ((await res.json()) as T) : null, missing: res.status === 404 };
  } catch {
    return { data: null, missing: false };
  }
}

async function getJson<T>(path: string, revalidate: number): Promise<T | null> {
  return (await lookup<T>(path, revalidate)).data;
}

const listingPath = (id: string) => `/listings/${id}`;
const auctionPath = (id: string) => `/auctions/${id}`;

/** True when there is certainly no public car at this address, so the page should answer 404. */
export async function listingIsMissing(id: string): Promise<boolean> {
  return !/^\d+$/.test(id) || (await lookup(listingPath(id), 600)).missing;
}

export async function auctionIsMissing(id: string): Promise<boolean> {
  return !/^\d+$/.test(id) || (await lookup(auctionPath(id), 120)).missing;
}

export function getListing(id: string): Promise<ListingDetail | null> {
  if (!/^\d+$/.test(id)) return Promise.resolve(null);
  return getJson<ListingDetail>(listingPath(id), 600);
}

export function getAuction(id: string): Promise<AuctionDetail | null> {
  if (!/^\d+$/.test(id)) return Promise.resolve(null);
  return getJson<AuctionDetail>(auctionPath(id), 120);
}

export function getDealer(slug: string): Promise<DealershipPublic | null> {
  if (!/^[a-z0-9-]{1,140}$/.test(slug)) return Promise.resolve(null);
  return getJson<DealershipPublic>(`/dealers/${slug}`, 600);
}

/** First page of the active listings matching a filter; null when the API didn't answer. */
export function searchListings(filter: Record<string, string>): Promise<Page<ListingCard> | null> {
  return getJson<Page<ListingCard>>(`/listings?${new URLSearchParams({ ...filter, page: "1", page_size: "12", sort: "newest" })}`, 1800);
}

/** Ids of the active listings, for the sitemap (capped so a huge catalogue can't stall the build). */
export async function listActiveListingIds(maxPages = 20): Promise<Pick<ListingCard, "id" | "created_at">[]> {
  const out: Pick<ListingCard, "id" | "created_at">[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const data = await getJson<Page<ListingCard>>(`/listings?page=${page}&page_size=48`, 3600);
    if (!data) break;
    out.push(...data.items.map(({ id, created_at }) => ({ id, created_at })));
    if (page >= data.pages) break;
  }
  return out;
}
