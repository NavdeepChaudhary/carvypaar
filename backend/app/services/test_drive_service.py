"""Test drive bookings.

A signed-in buyer picks a time for an active car. The seller (or anyone on the dealer team
that lists it) confirms or declines; either side can cancel. Every change notifies the other
side. Errors are ListingError, turned into JSON by app.main.
"""
from __future__ import annotations

from datetime import timedelta
from typing import Literal

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.security import ensure_aware, utcnow
from app.models import Listing, ListingStatus, NotificationType, TestDrive, TestDriveStatus, User
from app.schemas.test_drive import TestDriveCreate, TestDriveRead
from app.schemas.user import PublicUser
from app.services.listing_service import ListingError, approved_dealership_id, dealership_brief, is_owner
from app.services.notification_service import notify

MIN_NOTICE = timedelta(hours=1)
MAX_AHEAD = timedelta(days=60)
_OPEN = (TestDriveStatus.REQUESTED, TestDriveStatus.CONFIRMED)


def _when(td: TestDrive) -> str:
    # Shown in notifications; India Standard Time, which is where CarVypaar's buyers are.
    ist = ensure_aware(td.scheduled_at) + timedelta(hours=5, minutes=30)
    return ist.strftime("%a %d %b, %I:%M %p").replace(" 0", " ")


def _car(listing: Listing) -> str:
    return f"{listing.year} {listing.make} {listing.model}"


def _query():  # type: ignore[no-untyped-def]
    return select(TestDrive).options(
        selectinload(TestDrive.listing).selectinload(Listing.images),
        selectinload(TestDrive.listing).selectinload(Listing.dealership),
        selectinload(TestDrive.listing).selectinload(Listing.seller),
        selectinload(TestDrive.buyer),
    )


def to_read(td: TestDrive, viewer: User) -> TestDriveRead:
    listing = td.listing
    brief = dealership_brief(listing)
    return TestDriveRead(
        id=td.id,
        listing_id=listing.id,
        listing_title=listing.title,
        cover_image=listing.images[0].url if listing.images else None,
        location=listing.location,
        dealership=brief,
        buyer=PublicUser.model_validate(td.buyer),
        seller_name=brief.name if brief else listing.seller.full_name,
        phone=td.phone,
        contact_phone=listing.dealership.phone if brief and listing.dealership else None,
        scheduled_at=td.scheduled_at,
        note=td.note,
        seller_note=td.seller_note,
        status=td.status,
        is_seller=is_owner(listing, viewer),
        created_at=td.created_at,
        updated_at=td.updated_at,
    )


def _sellers(listing: Listing) -> list[int]:
    """Who hears about a booking: the seller, plus the dealer team for a dealership's car."""
    ids = {listing.seller_id}
    if dealership_brief(listing) is not None and listing.dealership is not None:
        ids.update(m.user_id for m in listing.dealership.members)
    return sorted(ids)


def book(db: Session, buyer: User, listing: Listing, data: TestDriveCreate) -> TestDrive:
    if is_owner(listing, buyer):
        raise ListingError("You can't book a test drive of your own car", 403)
    if listing.status != ListingStatus.ACTIVE:
        raise ListingError("This car isn't available for test drives", 409)
    now = utcnow()
    when = ensure_aware(data.scheduled_at)
    if when < now + MIN_NOTICE:
        raise ListingError("Pick a time at least an hour from now", 422)
    if when > now + MAX_AHEAD:
        raise ListingError("Pick a date within the next 60 days", 422)
    open_one = db.scalar(
        select(TestDrive.id).where(
            TestDrive.listing_id == listing.id, TestDrive.buyer_id == buyer.id,
            TestDrive.status.in_(_OPEN), TestDrive.scheduled_at >= now,
        )
    )
    if open_one:
        raise ListingError("You already have a test drive booked for this car. Cancel it to pick another time.", 409)

    td = TestDrive(listing_id=listing.id, buyer_id=buyer.id, scheduled_at=when, phone=data.phone, note=data.note)
    db.add(td)
    db.flush()
    for user_id in _sellers(listing):
        notify(db, user_id, NotificationType.TEST_DRIVE,
               title=f"Test drive request: {_car(listing)}",
               body=f"{buyer.full_name} would like to come on {_when(td)}. Phone: {data.phone}",
               link="/garage?tab=test-drives", data={"test_drive_id": td.id, "listing_id": listing.id})
    db.commit()
    return db.scalar(_query().where(TestDrive.id == td.id))  # type: ignore[return-value]


def list_for(db: Session, user: User, box: Literal["received", "sent"]) -> list[TestDrive]:
    stmt = _query()
    if box == "sent":
        stmt = stmt.where(TestDrive.buyer_id == user.id)
    else:
        mine = Listing.seller_id == user.id
        dealership_id = approved_dealership_id(user)
        if dealership_id is not None:
            mine = or_(mine, Listing.dealership_id == dealership_id)
        stmt = stmt.join(Listing, Listing.id == TestDrive.listing_id).where(mine)
    # Upcoming first (soonest at the top), then past ones.
    return list(db.scalars(stmt.order_by(TestDrive.scheduled_at.desc(), TestDrive.id.desc()).limit(200)))


def update(db: Session, user: User, td_id: int, status: str, seller_note: str | None) -> TestDrive:
    td = db.scalar(_query().where(TestDrive.id == td_id))
    if td is None:
        raise ListingError("Test drive not found", 404)
    listing = td.listing
    is_seller = is_owner(listing, user)
    is_buyer = td.buyer_id == user.id
    if not (is_seller or is_buyer):
        raise ListingError("Test drive not found", 404)

    target = TestDriveStatus(status)
    allowed: set[TestDriveStatus] = set()
    if is_seller:
        allowed |= {TestDriveStatus.CONFIRMED, TestDriveStatus.DECLINED} if td.status == TestDriveStatus.REQUESTED else set()
        allowed |= {TestDriveStatus.CANCELLED} if td.status == TestDriveStatus.CONFIRMED else set()
    if is_buyer and td.status in _OPEN:
        allowed.add(TestDriveStatus.CANCELLED)
    if target not in allowed:
        raise ListingError(f"Can't change a {td.status.value} test drive to {target.value}", 409)

    td.status = target
    if is_seller and seller_note is not None:
        td.seller_note = seller_note
    car = _car(listing)
    if is_seller and not (is_buyer and target == TestDriveStatus.CANCELLED):
        verb = {TestDriveStatus.CONFIRMED: "confirmed", TestDriveStatus.DECLINED: "declined",
                TestDriveStatus.CANCELLED: "cancelled"}[target]
        notify(db, td.buyer_id, NotificationType.TEST_DRIVE,
               title=f"Your test drive of the {car} was {verb}",
               body=f"{_when(td)}. {seller_note or ''}".strip(),
               link="/garage?tab=test-drives", data={"test_drive_id": td.id, "listing_id": listing.id})
    else:
        for user_id in _sellers(listing):
            notify(db, user_id, NotificationType.TEST_DRIVE,
                   title=f"{td.buyer.full_name} cancelled the test drive of the {car}",
                   body=_when(td), link="/garage?tab=test-drives", data={"test_drive_id": td.id})
    db.commit()
    return td
