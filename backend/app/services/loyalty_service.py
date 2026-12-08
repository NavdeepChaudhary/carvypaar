"""CarVypaar loyalty points.

Rules (see settings.LOYALTY_*):
  * every member gets LOYALTY_WELCOME_POINTS once (granted on sign-in or when the wallet is opened);
  * points are worth LOYALTY_STEP_RUPEES per LOYALTY_STEP_POINTS (1,000 points = Rs 100) and are used
    in whole steps, only toward buying a car: held on an offer (spent if the seller accepts, returned
    otherwise) or applied after winning an auction;
  * the seller always receives the full price; CarVypaar pays the points discount, capped at
    LOYALTY_MAX_COMMISSION_SHARE of its commission on that car;
  * there is no way to withdraw points as cash.

Every ledger write has a unique key, so a grant, hold, refund or redemption can't happen twice.
"""
from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import utcnow
from app.models import Auction, AuctionStatus, LoyaltyEntry, NotificationType, Offer, User
from app.services.listing_service import ListingError
from app.services.notification_service import notify


class LoyaltyError(ListingError):
    """Shown to the user as-is (400/409)."""


def points_to_rupees(points: int) -> Decimal:
    return Decimal(points) * settings.LOYALTY_STEP_RUPEES / settings.LOYALTY_STEP_POINTS


def _fmt_rupees(amount: Decimal) -> str:
    return f"₹{float(amount):,.0f}"


def max_points_for_price(price: Decimal) -> int | None:
    """Most points usable on a car at `price`: whole steps worth at most LOYALTY_MAX_COMMISSION_SHARE
    of CarVypaar's commission on it. None = no cap configured."""
    share = Decimal(str(settings.LOYALTY_MAX_COMMISSION_SHARE))
    if share <= 0:
        return None
    max_rupees = Decimal(price) * Decimal(str(settings.COMMISSION_PCT)) / 100 * share
    steps = int(max_rupees // settings.LOYALTY_STEP_RUPEES)
    return steps * settings.LOYALTY_STEP_POINTS


def balance(db: Session, user_id: int) -> int:
    return int(db.scalar(select(func.coalesce(func.sum(LoyaltyEntry.points), 0)).where(LoyaltyEntry.user_id == user_id)) or 0)


def _add(db: Session, *, user_id: int, points: int, kind: str, description: str, key: str, **links: int | None) -> bool:
    """Write one entry unless its key already exists. Returns True if it was written."""
    if db.scalar(select(LoyaltyEntry.id).where(LoyaltyEntry.key == key)) is not None:
        return False
    db.add(LoyaltyEntry(user_id=user_id, points=points, kind=kind, description=description[:200], key=key, **links))
    db.flush()
    return True


def ensure_welcome(db: Session, user: User) -> bool:
    """Grant the welcome bonus once per member. Commits. Returns True if granted just now."""
    if settings.LOYALTY_WELCOME_POINTS <= 0:
        return False
    try:
        granted = _add(db, user_id=user.id, points=settings.LOYALTY_WELCOME_POINTS, kind="welcome",
                       description="Welcome bonus", key=f"welcome:{user.id}")
        if granted:
            value = _fmt_rupees(points_to_rupees(settings.LOYALTY_WELCOME_POINTS))
            notify(db, user.id, NotificationType.SYSTEM,
                   title=f"🎁 {settings.LOYALTY_WELCOME_POINTS:,} welcome points added to your wallet",
                   body=f"Worth {value} off your next car on CarVypaar.",
                   link="/garage?tab=wallet", data={"points": settings.LOYALTY_WELCOME_POINTS})
        db.commit()
        return granted
    except IntegrityError:  # a parallel request granted it first
        db.rollback()
        return False


def validate_points(db: Session, user: User, points: int, price: Decimal, *, extra_available: int = 0) -> int:
    """Check a requested redemption; returns the points to use (0 = none).
    `extra_available` counts points that will be released by the same action (a replaced offer)."""
    if points <= 0:
        return 0
    step = settings.LOYALTY_STEP_POINTS
    if points % step:
        raise LoyaltyError(f"Use points in steps of {step:,} ({step:,} points = ₹{settings.LOYALTY_STEP_RUPEES})", 400)
    available = balance(db, user.id) + extra_available
    if points > available:
        raise LoyaltyError(f"You only have {available:,} points", 400)
    if points_to_rupees(points) >= price:
        raise LoyaltyError("Points can't cover the whole price of a car", 400)
    cap = max_points_for_price(price)
    if cap is not None and points > cap:
        raise LoyaltyError(
            f"On this car you can use up to {cap:,} points ({_fmt_rupees(points_to_rupees(cap))}). "
            "Keep the rest for your next purchase.",
            400,
        )
    return points


# ---------------------------------------------------------------- offers
def hold_for_offer(db: Session, offer: Offer) -> None:
    if offer.points_used > 0:
        _add(db, user_id=offer.buyer_id, points=-offer.points_used, kind="hold",
             description=f"Held for your offer on {offer.listing.title}", key=f"offer:{offer.id}:hold",
             listing_id=offer.listing_id, offer_id=offer.id)


def release_offer(db: Session, offer: Offer, reason: str) -> None:
    """Return the points held for an offer that didn't go through (no-op without points)."""
    if offer.points_used > 0:
        _add(db, user_id=offer.buyer_id, points=offer.points_used, kind="refund",
             description=f"Returned: offer {reason}", key=f"offer:{offer.id}:refund",
             listing_id=offer.listing_id, offer_id=offer.id)


# ---------------------------------------------------------------- auctions
def redeem_for_auction(db: Session, user: User, auction: Auction, points: int) -> Auction:
    if auction.status != AuctionStatus.ENDED or auction.winner_id != user.id or auction.final_price is None:
        raise LoyaltyError("Points can only be used on an auction you won", 403)
    if auction.winner_points_used:
        raise LoyaltyError("You already used points on this car", 409)
    end = auction.end_time if auction.end_time.tzinfo else auction.end_time.replace(tzinfo=utcnow().tzinfo)
    if utcnow() - end > timedelta(days=settings.LOYALTY_AUCTION_CLAIM_DAYS):
        raise LoyaltyError(f"Points must be used within {settings.LOYALTY_AUCTION_CLAIM_DAYS} days of winning", 409)
    points = validate_points(db, user, points, Decimal(auction.final_price))
    if points == 0:
        raise LoyaltyError("Choose how many points to use", 400)
    listing = auction.listing
    if not _add(db, user_id=user.id, points=-points, kind="redeem", description=f"Used on {listing.title}",
                key=f"auction:{auction.id}", listing_id=listing.id, auction_id=auction.id):
        raise LoyaltyError("You already used points on this car", 409)
    auction.winner_points_used = points
    discount = _fmt_rupees(points_to_rupees(points))
    notify(db, listing.seller_id, NotificationType.SYSTEM,
           title=f"The buyer used {discount} of CarVypaar points on your {listing.make} {listing.model}",
           body=f"You still receive the full {_fmt_rupees(Decimal(auction.final_price))}: the buyer pays "
                f"{_fmt_rupees(Decimal(auction.final_price) - points_to_rupees(points))} and CarVypaar pays {discount}.",
           link=f"/auctions/{auction.id}", data={"auction_id": auction.id, "points": points})
    db.commit()
    db.refresh(auction)
    return auction


# ---------------------------------------------------------------- wallet view
def wallet(db: Session, user: User) -> dict:
    ensure_welcome(db, user)
    entries = list(db.scalars(
        select(LoyaltyEntry).where(LoyaltyEntry.user_id == user.id)
        .order_by(LoyaltyEntry.created_at.desc(), LoyaltyEntry.id.desc()).limit(100)
    ))
    pts = balance(db, user.id)
    return {
        "balance": pts,
        "rupee_value": points_to_rupees(pts),
        "step_points": settings.LOYALTY_STEP_POINTS,
        "step_rupees": settings.LOYALTY_STEP_RUPEES,
        "commission_pct": settings.COMMISSION_PCT,
        "max_commission_share": max(0.0, settings.LOYALTY_MAX_COMMISSION_SHARE),
        "entries": entries,
    }
