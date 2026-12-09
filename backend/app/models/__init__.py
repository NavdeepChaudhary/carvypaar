"""Import every model here so SQLAlchemy relationships resolve and Alembic's
autogenerate sees the full metadata."""
from app.models.auction import Auction, Bid
from app.models.car import Favorite, Listing, ListingImage, ListingView
from app.models.dealer import DealerReview, Dealership, DealershipInvite, DealershipMember
from app.models.engagement import ListingInspection, ListingReport, SavedSearch
from app.models.enums import (
    AuctionStatus,
    BodyType,
    CarCondition,
    DealerRole,
    DealershipStatus,
    FuelType,
    ListingStatus,
    ListingType,
    NotificationType,
    OfferStatus,
    ReportReason,
    ReportStatus,
    TestDriveStatus,
    Transmission,
    UserRole,
)
from app.models.interaction import Message, Offer
from app.models.loyalty import LoyaltyEntry
from app.models.notification import Notification
from app.models.push import PushSubscription
from app.models.test_drive import TestDrive
from app.models.user import PasswordResetToken, RefreshToken, User

__all__ = [
    "Auction",
    "AuctionStatus",
    "Bid",
    "BodyType",
    "CarCondition",
    "DealerReview",
    "DealerRole",
    "Dealership",
    "DealershipInvite",
    "DealershipMember",
    "DealershipStatus",
    "Favorite",
    "FuelType",
    "Listing",
    "ListingImage",
    "ListingStatus",
    "ListingView",
    "ListingType",
    "LoyaltyEntry",
    "Message",
    "Notification",
    "NotificationType",
    "Offer",
    "OfferStatus",
    "PasswordResetToken",
    "PushSubscription",
    "RefreshToken",
    "ReportReason",
    "ReportStatus",
    "SavedSearch",
    "ListingInspection",
    "ListingReport",
    "TestDrive",
    "TestDriveStatus",
    "Transmission",
    "User",
    "UserRole",
]
