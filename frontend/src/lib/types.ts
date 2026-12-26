/** Types mirroring the backend Pydantic schemas. */

export type UserRole = "buyer" | "seller" | "admin";

export interface User {
  id: number;
  email: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  bio: string | null;
  location: string | null;
  role: UserRole;
  is_active: boolean;
  is_verified: boolean;
  has_password: boolean;
  has_google: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
  expires_in: number;
  user: User;
}

export interface ProfileUpdate {
  full_name?: string;
  phone?: string;
  bio?: string;
  location?: string;
}

// ---------------------------------------------------------------- listings
export type FuelType = "petrol" | "diesel" | "electric" | "hybrid" | "cng" | "lpg";
export type Transmission = "manual" | "automatic" | "semi_automatic";
export type BodyType =
  | "sedan" | "hatchback" | "suv" | "coupe" | "convertible" | "wagon" | "pickup" | "van" | "minivan";
export type CarCondition = "new" | "excellent" | "good" | "fair" | "poor";
export type ListingType = "sale" | "auction";
export type ListingStatus = "pending" | "active" | "sold" | "rejected" | "inactive";

export interface PublicUser {
  id: number;
  full_name: string;
  avatar_url: string | null;
  location: string | null;
  role: UserRole;
  created_at: string;
}

export interface ListingImage {
  id: number;
  url: string;
  position: number;
}

export interface ListingCard {
  id: number;
  title: string;
  make: string;
  model: string;
  year: number;
  mileage: number;
  fuel_type: FuelType;
  transmission: Transmission;
  body_type: BodyType;
  condition: CarCondition;
  location: string;
  price: number;
  listing_type: ListingType;
  status: ListingStatus;
  cover_image: string | null;
  image_count: number;
  views_count: number;
  created_at: string;
  is_favorite: boolean;
  auction_id: number | null;
  estimated_price: number | null;
  price_rating: PriceRating | null;
  /** The verified dealership listing this car, if any. */
  dealership: DealershipBrief | null;
  /** Shown first in search while featured. */
  is_featured: boolean;
  /** Passed a CarVypaar inspection. */
  is_certified: boolean;
}

export type InspectionVerdict = "good" | "fair" | "attention";

export interface Inspection {
  score: number;
  checklist: Record<string, InspectionVerdict>;
  notes: string;
  updated_at: string;
}

export interface ListingDetail extends ListingCard {
  color: string;
  description: string;
  features: string[];
  images: ListingImage[];
  seller: PublicUser;
  favorites_count: number;
  updated_at: string;
  is_owner: boolean;
  price_insight: PriceInsight | null;
  inspection: Inspection | null;
  featured_until: string | null;
}

/** Body for create (all required) and update (partial). */
export interface ListingInput {
  title: string;
  make: string;
  model: string;
  year: number;
  mileage: number;
  fuel_type: FuelType;
  transmission: Transmission;
  body_type: BodyType;
  condition: CarCondition;
  color: string;
  location: string;
  price: number;
  description: string;
  features: string[];
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
}

export interface MakeModels {
  make: string;
  count: number;
  models: string[];
}

// ---------------------------------------------------------------- interactions
export type OfferStatus = "pending" | "accepted" | "rejected" | "withdrawn";

export interface Offer {
  id: number;
  listing_id: number;
  listing_title: string;
  listing_price: number;
  cover_image: string | null;
  buyer: PublicUser;
  amount: number;
  message: string | null;
  status: OfferStatus;
  /** Loyalty points the buyer applied; CarVypaar pays the seller `points_discount` rupees. */
  points_used: number;
  points_discount: number;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: number;
  listing_id: number;
  listing_title: string;
  sender: PublicUser;
  recipient: PublicUser;
  body: string;
  read_at: string | null;
  created_at: string;
  /** Dealer cars: the buyer in this conversation (a dealer team shares one thread per buyer). */
  customer: PublicUser | null;
  /** True when I see this as part of my dealer team rather than as a party to it. */
  via_team: boolean;
}

// ---------------------------------------------------------------- auctions
export type AuctionStatus = "scheduled" | "live" | "ended" | "cancelled";

export interface AuctionState {
  id: number;
  listing_id: number;
  status: AuctionStatus;
  starting_price: number;
  bid_increment: number;
  current_price: number | null;
  min_next_bid: number;
  bid_count: number;
  start_time: string;
  end_time: string;
  original_end_time: string;
  extended: boolean;
  has_reserve: boolean;
  reserve_met: boolean | null;
  leading_bidder_id: number | null;
  winner_id: number | null;
  final_price: number | null;
  /** Loyalty points the winner applied after winning. */
  winner_points_used: number;
  server_time: string;
}

export interface Bid {
  id: number;
  auction_id: number;
  amount: number;
  created_at: string;
  bidder: { id: number; display_name: string };
}

export interface AuctionCard {
  auction: AuctionState;
  listing: ListingCard;
}

export interface AuctionDetail {
  auction: AuctionState;
  listing: ListingDetail;
  bids: Bid[];
  is_seller: boolean;
  my_max_bid: number | null;
  watchers: number;
}

export interface BidResult {
  bid: Bid;
  auction: AuctionState;
  extended: boolean;
}

export type BidOutcome = "upcoming" | "leading" | "outbid" | "won" | "lost" | "cancelled";

export interface MyBid {
  auction: AuctionState;
  listing: ListingCard;
  my_max_bid: number;
  outcome: BidOutcome;
}

export interface AuctionCreate {
  starting_price: number;
  reserve_price?: number;
  bid_increment: number;
  start_time?: string;
  end_time: string;
}

export type NotificationType =
  | "outbid" | "auction_won" | "auction_ended" | "offer_received" | "offer_updated"
  | "message" | "listing_approved" | "listing_rejected" | "dealer_update" | "dealer_invite" | "test_drive" | "price_drop" | "dealer_review" | "saved_search" | "listing_report" | "system";

export interface AppNotification {
  id: number;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  data: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

// ---------------------------------------------------------------- AI price predictor
export type PriceRating = "great_deal" | "fair" | "overpriced";
export type PriceConfidence = "high" | "medium" | "low";

export interface PriceFactor {
  key: string;
  label: string;
  value: string;
  impact: number;
  direction: "up" | "down";
}

export interface PriceInsight {
  estimated_price: number;
  low: number;
  high: number;
  confidence: PriceConfidence;
  rating: PriceRating | null;
  delta_pct: number | null;
  factors: PriceFactor[];
  model_version: string;
}

export interface PricePredictRequest {
  make: string;
  model: string;
  year: number;
  mileage: number;
  fuel_type: FuelType;
  transmission: Transmission;
  body_type: BodyType;
  condition: CarCondition;
  location: string;
  asking_price?: number;
}

export interface PricePrediction {
  estimated_price: number;
  low: number;
  high: number;
  interval: number;
  confidence: PriceConfidence;
  factors: PriceFactor[];
  deal: { rating: PriceRating; asking_price: number; delta: number; delta_pct: number } | null;
  unseen: string[];
  model_version: string;
  currency: "INR";
}

export interface QuickPriceRequest {
  make: string;
  model: string;
  year: number;
  fuel_type: FuelType;
  transmission: Transmission | null;
  body_type: BodyType | null;
  location: string | null;
}

export interface QuickPrice extends PricePrediction {
  assumed_mileage: number;
  assumed_transmission: Transmission | null;
}

export interface ModelInfo {
  available: boolean;
  version?: string;
  trained_at?: string;
  rows?: number;
  sources?: Record<string, number>;
  metrics?: Record<string, number>;
  feature_importance?: Record<string, number>;
  interval?: number;
  message?: string;
}

// ---------------------------------------------------------------- admin
export interface DailyPoint {
  date: string;
  listings: number;
  users: number;
  bids: number;
}

export interface AdminStats {
  users_total: number;
  users_by_role: Record<string, number>;
  users_new_7d: number;
  users_new_prev_7d: number;
  listings_by_status: Record<string, number>;
  listings_new_7d: number;
  listings_new_prev_7d: number;
  pending_review: number;
  auctions_by_status: Record<string, number>;
  bids_total: number;
  bids_7d: number;
  gmv: number;
  gmv_7d: number;
  daily: DailyPoint[];
  top_makes: { label: string; count: number }[];
}

export interface PublicStats {
  active_listings: number;
  live_auctions: number;
  auctions_closed: number;
  members: number;
}

export interface AdminListingRow {
  listing: ListingCard;
  seller_id: number;
  seller_name: string;
  seller_email: string;
  seller_phone: string | null;
  rejection_reason: string | null;
  updated_at: string;
}

export interface AdminUserRow {
  user: User;
  listings: number;
  bids: number;
  last_login_at: string | null;
  updated_at: string;
}

export interface AdminSaleRow {
  listing_id: number;
  title: string;
  cover_image: string | null;
  sold_via: "auction" | "offer" | "direct";
  sold_price: number;
  commission: number;
  seller_amount: number;
  points_used: number;
  points_discount: number;
  seller_name: string;
  buyer_id: number | null;
  buyer_name: string | null;
  buyer_email: string | null;
  sold_at: string;
}

export interface AdminSales {
  commission_pct: number;
  cars_sold: number;
  gross: number;
  commission: number;
  /** Total CarVypaar pays sellers for buyers' loyalty points, and commission after that. */
  points_discount: number;
  net_commission: number;
  items: AdminSaleRow[];
}

export interface AdminAuctionRow {
  auction: AuctionState;
  listing_id: number;
  listing_title: string;
  seller_name: string;
  cover_image: string | null;
}

// ---------------------------------------------------------------- loyalty wallet
export type LoyaltyKind = "welcome" | "hold" | "refund" | "redeem";

export interface LoyaltyEntry {
  id: number;
  points: number; // + credit, - held or spent
  kind: LoyaltyKind;
  description: string;
  listing_id: number | null;
  offer_id: number | null;
  auction_id: number | null;
  created_at: string;
}

export interface Wallet {
  balance: number;
  rupee_value: number;
  /** Points are used in whole steps of `step_points`, each worth `step_rupees` off a car. */
  step_points: number;
  step_rupees: number;
  /** Points may cover at most `max_commission_share` of CarVypaar's `commission_pct` fee on a car (0 = no cap). */
  commission_pct: number;
  max_commission_share: number;
  entries: LoyaltyEntry[];
}

// ---------------------------------------------------------------- dealers
export type DealershipStatus = "pending" | "approved" | "rejected" | "suspended";
export type DealerRole = "owner" | "staff";

export interface DealershipBrief {
  id: number;
  name: string;
  slug: string;
  city: string;
  logo_url: string | null;
  /** The public showroom phone. */
  phone: string;
}

/** A verified dealer's public showroom profile. */
export interface DealershipPublic extends DealershipBrief {
  email: string | null;
  address: string;
  website: string | null;
  description: string;
  approved_at: string | null;
  created_at: string;
  active_cars: number;
  sold_cars: number;
  /** 1-5, one decimal; null until someone reviews. */
  rating_avg: number | null;
  rating_count: number;
}

/** Everything, for the dealership's own team and admins. */
export interface Dealership extends DealershipPublic {
  status: DealershipStatus;
  rejection_reason: string | null;
  gst_number: string | null;
  owner_id: number;
  updated_at: string;
}

export interface DealershipInput {
  name: string;
  phone: string;
  email: string | null;
  address: string;
  city: string;
  gst_number: string | null;
  website: string | null;
  description: string;
}

export interface DealerInviteForMe {
  id: number;
  dealership: DealershipBrief;
  invited_by: string | null;
  created_at: string;
}

export interface DealerMe {
  dealership: Dealership | null;
  role: DealerRole | null;
  invites: DealerInviteForMe[];
}

export interface DealerMember {
  user_id: number;
  full_name: string;
  email: string;
  avatar_url: string | null;
  role: DealerRole;
  joined_at: string;
  listings: number;
}

export interface DealerTeam {
  members: DealerMember[];
  invites: { id: number; email: string; created_at: string }[];
}

export interface DealerListingRow {
  listing: ListingCard;
  listed_by: string;
  offers_pending: number;
}

export interface DealerDashboard {
  cars_total: number;
  cars_by_status: Record<ListingStatus, number>;
  views_total: number;
  favorites_total: number;
  offers_pending: number;
  sold_30d: number;
  team_size: number;
  top_listings: ListingCard[];
  /** New viewers per day for the last 30 days, oldest first. */
  views_daily: { date: string; views: number }[];
  /** Live 30+ days, oldest first, with a tip each. */
  stale_listings: { listing: ListingCard; days_listed: number; favorites: number; tip: string }[];
  rating_avg: number | null;
  rating_count: number;
}

export interface DealerReview {
  id: number;
  rating: number;
  comment: string;
  reply: string | null;
  author: string;
  is_mine: boolean;
  created_at: string;
  updated_at: string;
}

export interface DealerReviewList {
  rating_avg: number | null;
  rating_count: number;
  breakdown: Record<string, number>;
  items: DealerReview[];
  mine: DealerReview | null;
  can_review: boolean;
  is_team: boolean;
}

export interface DealerImportResult {
  created: number;
  created_ids: number[];
  errors: { row: number; message: string }[];
}

export interface AdminDealerRow {
  dealership: Dealership;
  owner_name: string;
  owner_email: string;
  members: number;
  cars: number;
}

// ---------------------------------------------------------------- test drives
export type TestDriveStatus = "requested" | "confirmed" | "declined" | "cancelled";

export interface TestDrive {
  id: number;
  listing_id: number;
  listing_title: string;
  cover_image: string | null;
  location: string;
  dealership: DealershipBrief | null;
  buyer: PublicUser;
  seller_name: string;
  /** The buyer's phone. */
  phone: string;
  /** The dealership's showroom phone, for dealer cars. */
  contact_phone: string | null;
  scheduled_at: string;
  note: string | null;
  seller_note: string | null;
  status: TestDriveStatus;
  /** True when the viewer is on the selling side. */
  is_seller: boolean;
  created_at: string;
  updated_at: string;
}

// ---------------------------------------------------------------- saved searches, reports
export interface SavedSearch {
  id: number;
  name: string;
  filters: Record<string, string | number | boolean>;
  created_at: string;
  last_alert_at: string | null;
}

export type ReportReason = "scam" | "wrong_details" | "sold" | "duplicate" | "offensive" | "other";
export type ReportStatus = "open" | "resolved" | "dismissed";

export interface AdminReportRow {
  id: number;
  listing_id: number;
  listing_title: string;
  listing_status: ListingStatus;
  reporter_name: string;
  reporter_email: string;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  resolution: string | null;
  open_reports_on_listing: number;
  created_at: string;
}
