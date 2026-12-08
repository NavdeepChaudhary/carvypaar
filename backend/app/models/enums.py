"""Enumerations shared by models, schemas and (later) the ML pipeline."""
from enum import StrEnum


class UserRole(StrEnum):
    BUYER = "buyer"
    SELLER = "seller"
    ADMIN = "admin"


class DealershipStatus(StrEnum):
    PENDING = "pending"        # applied, waiting for an admin
    APPROVED = "approved"      # verified dealer: showroom page is public, badge on cars
    REJECTED = "rejected"      # the owner can edit the details and re-apply
    SUSPENDED = "suspended"    # taken down by an admin


class DealerRole(StrEnum):
    OWNER = "owner"    # manages the business details and the team
    STAFF = "staff"    # manages the dealership's cars


class FuelType(StrEnum):
    PETROL = "petrol"
    DIESEL = "diesel"
    ELECTRIC = "electric"
    HYBRID = "hybrid"
    CNG = "cng"
    LPG = "lpg"


class Transmission(StrEnum):
    MANUAL = "manual"
    AUTOMATIC = "automatic"
    SEMI_AUTOMATIC = "semi_automatic"


class BodyType(StrEnum):
    SEDAN = "sedan"
    HATCHBACK = "hatchback"
    SUV = "suv"
    COUPE = "coupe"
    CONVERTIBLE = "convertible"
    WAGON = "wagon"
    PICKUP = "pickup"
    VAN = "van"
    MINIVAN = "minivan"


class CarCondition(StrEnum):
    NEW = "new"
    EXCELLENT = "excellent"
    GOOD = "good"
    FAIR = "fair"
    POOR = "poor"


class ListingType(StrEnum):
    SALE = "sale"
    AUCTION = "auction"


class ListingStatus(StrEnum):
    PENDING = "pending"      # awaiting admin approval
    ACTIVE = "active"        # visible to buyers
    SOLD = "sold"
    REJECTED = "rejected"    # rejected by admin
    INACTIVE = "inactive"    # hidden by seller


class AuctionStatus(StrEnum):
    SCHEDULED = "scheduled"
    LIVE = "live"
    ENDED = "ended"
    CANCELLED = "cancelled"


class OfferStatus(StrEnum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    REJECTED = "rejected"
    WITHDRAWN = "withdrawn"


class TestDriveStatus(StrEnum):
    REQUESTED = "requested"    # the buyer asked; waiting for the seller
    CONFIRMED = "confirmed"    # the seller agreed to the time
    DECLINED = "declined"      # the seller can't do that time
    CANCELLED = "cancelled"    # the buyer (or seller, after confirming) called it off


class ReportReason(StrEnum):
    SCAM = "scam"                    # asks for money upfront, fake seller...
    WRONG_DETAILS = "wrong_details"  # year, km or photos don't match the car
    SOLD = "sold"                    # already sold but still listed
    DUPLICATE = "duplicate"
    OFFENSIVE = "offensive"
    OTHER = "other"


class ReportStatus(StrEnum):
    OPEN = "open"
    RESOLVED = "resolved"    # an admin acted on it (e.g. removed or fixed the listing)
    DISMISSED = "dismissed"  # nothing wrong found


class NotificationType(StrEnum):
    OUTBID = "outbid"
    AUCTION_WON = "auction_won"
    AUCTION_ENDED = "auction_ended"
    OFFER_RECEIVED = "offer_received"
    OFFER_UPDATED = "offer_updated"
    MESSAGE = "message"
    LISTING_APPROVED = "listing_approved"
    LISTING_REJECTED = "listing_rejected"
    DEALER_UPDATE = "dealer_update"    # dealership approved / rejected / suspended
    DEALER_INVITE = "dealer_invite"    # invited to join a dealership's team
    TEST_DRIVE = "test_drive"          # requested / confirmed / declined / cancelled
    PRICE_DROP = "price_drop"          # a car you saved got cheaper
    DEALER_REVIEW = "dealer_review"    # a buyer reviewed your dealership
    SAVED_SEARCH = "saved_search"      # a new car matches a search you saved
    LISTING_REPORT = "listing_report"  # (admins) a user reported a listing
    SYSTEM = "system"
