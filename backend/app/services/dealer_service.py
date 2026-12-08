"""Dealer accounts: applying, admin review, the team, the dashboard and CSV bulk upload.

Rules:
  * A user belongs to at most one dealership. The applicant becomes its owner.
  * A dealership is public (showroom page, badge on its cars) only while APPROVED.
  * Members of an approved dealership list cars under it, and every member can manage
    every one of its cars (see listing_service.can_manage).
  * Only the owner edits the business details and the team. People join by accepting
    an invite sent to the email they sign in with.

Errors are raised as ListingError (status code + message), which app.main turns into JSON.
"""
from __future__ import annotations

import csv
import io
import math
import re
import unicodedata
from datetime import timedelta
from decimal import Decimal, InvalidOperation
from typing import Any

from fastapi import UploadFile
from pydantic import ValidationError
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.security import ensure_aware, utcnow
from app.models import (
    DealerReview,
    Dealership,
    DealershipInvite,
    DealershipMember,
    DealershipStatus,
    DealerRole,
    Favorite,
    Listing,
    ListingStatus,
    ListingView,
    Message,
    NotificationType,
    Offer,
    OfferStatus,
    TestDrive,
    User,
    UserRole,
)
from app.schemas.common import Page
from app.schemas.dealer import (
    AdminDealerRow,
    DailyViews,
    DealerDashboard,
    DealerListingRow,
    DealerMe,
    DealershipApply,
    DealershipPublic,
    DealershipRead,
    DealershipUpdate,
    ImportResult,
    ImportRowError,
    InviteRead,
    MemberRead,
    MyInvite,
    ReviewCreate,
    ReviewList,
    ReviewRead,
    TeamRead,
)
from app.schemas.engagement import StaleListing
from app.schemas.listing import DealershipBrief, ListingCreate
from app.services import listing_service, price_service
from app.services.images import OUTPUT_EXTENSION, process_upload
from app.services.listing_service import CARD_LOADS, ListingError
from app.services.notification_service import notify
from app.services.storage import delete_quietly, get_storage

MAX_TEAM_SIZE = 50
MAX_CSV_BYTES = 1024 * 1024
_RESERVED_SLUGS = {"me", "apply", "invites"}  # API paths under /dealers/


# ---------------------------------------------------------------- lookups
def membership(user: User) -> DealershipMember | None:
    return user.dealer_membership


def my_dealership(user: User) -> Dealership:
    m = membership(user)
    if m is None:
        raise ListingError("You're not part of a dealership", 404)
    return m.dealership


def owned_dealership(user: User) -> Dealership:
    m = membership(user)
    if m is None:
        raise ListingError("You're not part of a dealership", 404)
    if m.role != DealerRole.OWNER:
        raise ListingError("Only the dealership's owner can do this", 403)
    return m.dealership


def approved_dealership(user: User) -> Dealership:
    d = my_dealership(user)
    if d.status != DealershipStatus.APPROVED:
        raise ListingError("Your dealership isn't approved yet", 409)
    return d


def _slugify(name: str) -> str:
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_name.lower()).strip("-")
    return slug[:120] or "dealer"


def _unique_slug(db: Session, name: str) -> str:
    base = _slugify(name)
    taken = set(db.scalars(select(Dealership.slug).where(Dealership.slug.like(f"{base}%")))) | _RESERVED_SLUGS
    if base not in taken:
        return base
    n = 2
    while f"{base}-{n}" in taken:
        n += 1
    return f"{base}-{n}"


def _counts(db: Session, dealership_ids: list[int]) -> dict[int, dict[str, Any]]:
    """Active/sold car counts and the star rating, per dealership."""
    out: dict[int, dict[str, Any]] = {
        i: {"active_cars": 0, "sold_cars": 0, "rating_avg": None, "rating_count": 0} for i in dealership_ids
    }
    if not dealership_ids:
        return out
    for d_id, avg, count in db.execute(
        select(DealerReview.dealership_id, func.avg(DealerReview.rating), func.count())
        .where(DealerReview.dealership_id.in_(dealership_ids))
        .group_by(DealerReview.dealership_id)
    ).all():
        out[d_id]["rating_avg"] = round(float(avg), 1)
        out[d_id]["rating_count"] = count
    rows = db.execute(
        select(Listing.dealership_id, Listing.status, func.count())
        .where(Listing.dealership_id.in_(dealership_ids), Listing.status.in_([ListingStatus.ACTIVE, ListingStatus.SOLD]))
        .group_by(Listing.dealership_id, Listing.status)
    ).all()
    for d_id, status, count in rows:
        out[d_id]["active_cars" if status == ListingStatus.ACTIVE else "sold_cars"] = count
    return out


def to_public(db: Session, d: Dealership) -> DealershipPublic:
    return DealershipPublic.model_validate(d).model_copy(update=_counts(db, [d.id])[d.id])


def to_read(db: Session, d: Dealership) -> DealershipRead:
    return DealershipRead.model_validate(d).model_copy(update=_counts(db, [d.id])[d.id])


def _notify_admins(db: Session, title: str, body: str = "") -> None:
    admin_ids = db.scalars(select(User.id).where(User.role == UserRole.ADMIN, User.is_active.is_(True)))
    for admin_id in admin_ids:
        notify(db, admin_id, NotificationType.DEALER_UPDATE, title=title, body=body, link="/admin?tab=dealers")


def _notify_team(db: Session, d: Dealership, title: str, body: str = "", link: str = "/dealer") -> None:
    for m in d.members:
        notify(db, m.user_id, NotificationType.DEALER_UPDATE, title=title, body=body, link=link,
               data={"dealership_id": d.id})


def _ensure_seller(user: User) -> None:
    """Dealers list cars, so a buyer account becomes a seller account (admins keep their role)."""
    if user.role == UserRole.BUYER:
        user.role = UserRole.SELLER


# ---------------------------------------------------------------- my dealership
def me(db: Session, user: User) -> DealerMe:
    m = membership(user)
    return DealerMe(
        dealership=to_read(db, m.dealership) if m else None,
        role=m.role if m else None,
        invites=[] if m else my_invites(db, user),
    )


def apply(db: Session, user: User, data: DealershipApply) -> Dealership:
    if membership(user) is not None:
        raise ListingError("You're already part of a dealership", 409)
    d = Dealership(owner_id=user.id, slug=_unique_slug(db, data.name), status=DealershipStatus.PENDING,
                   **data.model_dump())
    d.members.append(DealershipMember(user_id=user.id, role=DealerRole.OWNER))
    db.add(d)
    # Applying replaces any invites to other teams.
    db.execute(DealershipInvite.__table__.delete().where(DealershipInvite.email == user.email.lower()))
    db.flush()
    _notify_admins(db, f"New dealer application: {d.name}", f"{d.city} · {user.full_name} ({user.email})")
    db.commit()
    db.refresh(d)
    return d


def update_details(db: Session, user: User, data: DealershipUpdate) -> Dealership:
    d = owned_dealership(user)
    if d.status == DealershipStatus.SUSPENDED:
        raise ListingError("This dealership is suspended. Contact support to restore it.", 409)
    changes = data.model_dump(exclude_unset=True)
    for required in ("name", "phone", "address", "city"):
        if required in changes and changes[required] is None:
            raise ListingError(f"{required.capitalize()} can't be empty", 422)
    if "description" in changes and changes["description"] is None:
        changes["description"] = ""
    for field, value in changes.items():  # null clears the optional email, GSTIN and website
        setattr(d, field, value)
    if changes and d.status == DealershipStatus.REJECTED:  # editing re-submits the application
        d.status = DealershipStatus.PENDING
        d.rejection_reason = None
        _notify_admins(db, f"Dealer application updated: {d.name}", "Re-submitted for review")
    db.commit()
    db.refresh(d)
    return d


def set_logo(db: Session, user: User, upload: UploadFile) -> Dealership:
    d = owned_dealership(user)
    data = process_upload(upload)
    stored = get_storage().save(data, extension=OUTPUT_EXTENSION, folder=f"dealers/{d.id}")
    old_key = d.logo_key
    d.logo_url, d.logo_key = stored.url, stored.key
    try:
        db.commit()
    except Exception:
        db.rollback()
        delete_quietly(stored.key)
        raise
    if old_key:
        delete_quietly(old_key)
    db.refresh(d)
    return d


# ---------------------------------------------------------------- team
def team(db: Session, user: User) -> TeamRead:
    d = my_dealership(user)
    counts = dict(
        db.execute(
            select(Listing.seller_id, func.count())
            .where(Listing.dealership_id == d.id)
            .group_by(Listing.seller_id)
        ).all()
    )
    members = db.scalars(
        select(DealershipMember).where(DealershipMember.dealership_id == d.id)
        .options(selectinload(DealershipMember.user)).order_by(DealershipMember.id)
    )
    return TeamRead(
        members=[
            MemberRead(user_id=m.user_id, full_name=m.user.full_name, email=m.user.email, avatar_url=m.user.avatar_url,
                       role=m.role, joined_at=m.created_at, listings=counts.get(m.user_id, 0))
            for m in members
        ],
        # Only the owner manages invites; staff see the team without them.
        invites=[InviteRead(id=i.id, email=i.email, created_at=i.created_at) for i in d.invites]
        if membership(user).role == DealerRole.OWNER  # type: ignore[union-attr]
        else [],
    )


def invite(db: Session, owner: User, email: str) -> DealershipInvite:
    d = owned_dealership(owner)
    if d.status != DealershipStatus.APPROVED:
        raise ListingError("You can add your team once your dealership is approved", 409)
    email = email.strip().lower()
    if len(d.members) + len(d.invites) >= MAX_TEAM_SIZE:
        raise ListingError(f"A dealership can have at most {MAX_TEAM_SIZE} team members", 409)
    if any(m.user.email == email for m in d.members):
        raise ListingError("They're already on your team", 409)
    if any(i.email == email for i in d.invites):
        raise ListingError("You've already invited this email", 409)
    invitee = db.scalar(select(User).where(User.email == email))
    if invitee is not None and invitee.dealer_membership is not None:
        raise ListingError("That person already belongs to a dealership", 409)

    inv = DealershipInvite(dealership_id=d.id, email=email, invited_by_id=owner.id)
    db.add(inv)
    db.flush()
    if invitee is not None:  # otherwise they see it when they first sign in with that email
        notify(db, invitee.id, NotificationType.DEALER_INVITE, title=f"{d.name} invited you to join their team",
               body=f"Invited by {owner.full_name}", link="/dealer", data={"invite_id": inv.id, "dealership_id": d.id})
    db.commit()
    db.refresh(inv)
    return inv


def cancel_invite(db: Session, owner: User, invite_id: int) -> None:
    d = owned_dealership(owner)
    inv = next((i for i in d.invites if i.id == invite_id), None)
    if inv is None:
        raise ListingError("Invite not found", 404)
    db.delete(inv)
    db.commit()


def my_invites(db: Session, user: User) -> list[MyInvite]:
    rows = db.scalars(
        select(DealershipInvite)
        .join(Dealership, Dealership.id == DealershipInvite.dealership_id)
        .where(DealershipInvite.email == user.email.lower(), Dealership.status == DealershipStatus.APPROVED)
        .options(selectinload(DealershipInvite.dealership))
        .order_by(DealershipInvite.created_at.desc())
    )
    out = []
    for inv in rows:
        inviter = db.get(User, inv.invited_by_id) if inv.invited_by_id else None
        out.append(MyInvite(id=inv.id, dealership=DealershipBrief.model_validate(inv.dealership),
                            invited_by=inviter.full_name if inviter else None, created_at=inv.created_at))
    return out


def _my_invite(db: Session, user: User, invite_id: int) -> DealershipInvite:
    inv = db.get(DealershipInvite, invite_id)
    if inv is None or inv.email != user.email.lower():
        raise ListingError("Invite not found", 404)
    return inv


def accept_invite(db: Session, user: User, invite_id: int) -> Dealership:
    inv = _my_invite(db, user, invite_id)
    d = inv.dealership
    if membership(user) is not None:
        raise ListingError("You're already part of a dealership. Leave it first.", 409)
    if d.status != DealershipStatus.APPROVED:
        raise ListingError("This dealership isn't accepting new members right now", 409)
    db.add(DealershipMember(dealership_id=d.id, user_id=user.id, role=DealerRole.STAFF))
    _ensure_seller(user)
    db.execute(DealershipInvite.__table__.delete().where(DealershipInvite.email == user.email.lower()))
    notify(db, d.owner_id, NotificationType.DEALER_UPDATE, title=f"{user.full_name} joined {d.name}",
           link="/dealer?tab=team", data={"dealership_id": d.id})
    db.commit()
    db.refresh(user)
    return d


def decline_invite(db: Session, user: User, invite_id: int) -> None:
    db.delete(_my_invite(db, user, invite_id))
    db.commit()


def _hand_cars_to_owner(db: Session, d: Dealership, user_id: int) -> None:
    """A leaving member's dealership cars stay with the dealership, under the owner's name."""
    db.execute(
        update(Listing)
        .where(Listing.dealership_id == d.id, Listing.seller_id == user_id)
        .values(seller_id=d.owner_id)
    )


def remove_member(db: Session, owner: User, user_id: int) -> None:
    d = owned_dealership(owner)
    m = next((m for m in d.members if m.user_id == user_id), None)
    if m is None:
        raise ListingError("Team member not found", 404)
    if m.role == DealerRole.OWNER:
        raise ListingError("The owner can't be removed from the team", 409)
    _hand_cars_to_owner(db, d, user_id)
    d.members.remove(m)
    notify(db, user_id, NotificationType.DEALER_UPDATE, title=f"You were removed from {d.name}'s team")
    db.commit()


def leave(db: Session, user: User) -> None:
    m = membership(user)
    if m is None:
        raise ListingError("You're not part of a dealership", 404)
    if m.role == DealerRole.OWNER:
        raise ListingError("Owners can't leave their own dealership", 409)
    d = m.dealership
    _hand_cars_to_owner(db, d, user.id)
    d.members.remove(m)
    notify(db, d.owner_id, NotificationType.DEALER_UPDATE, title=f"{user.full_name} left {d.name}'s team",
           link="/dealer?tab=team")
    db.commit()
    db.expire(user, ["dealer_membership"])


# ---------------------------------------------------------------- cars and dashboard
def private_listing_count(db: Session, user: User) -> int:
    return db.scalar(
        select(func.count()).select_from(Listing).where(Listing.seller_id == user.id, Listing.dealership_id.is_(None))
    ) or 0


def claim_listings(db: Session, user: User) -> int:
    """Move my own private listings into my (approved) dealership's showroom."""
    d = approved_dealership(user)
    result = db.execute(
        update(Listing)
        .where(Listing.seller_id == user.id, Listing.dealership_id.is_(None))
        .values(dealership_id=d.id)
    )
    db.commit()
    return result.rowcount or 0


def dealer_listings(db: Session, user: User, status: ListingStatus | None) -> list[DealerListingRow]:
    d = approved_dealership(user)
    stmt = select(Listing).where(Listing.dealership_id == d.id)
    if status is not None:
        stmt = stmt.where(Listing.status == status)
    rows = list(db.scalars(
        stmt.options(*CARD_LOADS, selectinload(Listing.seller))
        .order_by(Listing.created_at.desc(), Listing.id.desc()).limit(500)
    ))
    pending = dict(db.execute(
        select(Offer.listing_id, func.count())
        .where(Offer.listing_id.in_([r.id for r in rows]), Offer.status == OfferStatus.PENDING)
        .group_by(Offer.listing_id)
    ).all()) if rows else {}
    cards = price_service.annotate_cards([listing_service.to_card(r) for r in rows], rows)
    return [DealerListingRow(listing=c, listed_by=r.seller.full_name, offers_pending=pending.get(r.id, 0))
            for c, r in zip(cards, rows, strict=True)]


def dashboard(db: Session, user: User) -> DealerDashboard:
    d = approved_dealership(user)
    of_dealer = Listing.dealership_id == d.id
    by_status = {s.value: 0 for s in ListingStatus}
    for status, count in db.execute(select(Listing.status, func.count()).where(of_dealer).group_by(Listing.status)):
        by_status[status.value] = count
    views = db.scalar(select(func.coalesce(func.sum(Listing.views_count), 0)).where(of_dealer)) or 0
    favs = db.scalar(select(func.count()).select_from(Favorite).join(Listing).where(of_dealer)) or 0
    offers = db.scalar(
        select(func.count()).select_from(Offer).join(Listing).where(of_dealer, Offer.status == OfferStatus.PENDING)
    ) or 0
    sold_30d = db.scalar(
        select(func.count()).select_from(Listing)
        .where(of_dealer, Listing.status == ListingStatus.SOLD, Listing.updated_at >= utcnow() - timedelta(days=30))
    ) or 0
    top = list(db.scalars(
        select(Listing).where(of_dealer, Listing.status == ListingStatus.ACTIVE).options(*CARD_LOADS)
        .order_by(Listing.views_count.desc(), Listing.id.desc()).limit(5)
    ))
    since = (utcnow() - timedelta(days=29)).date()
    per_day = {
        str(day): count
        for day, count in db.execute(
            select(func.date(ListingView.created_at), func.count())
            .join(Listing, Listing.id == ListingView.listing_id)
            .where(of_dealer, ListingView.created_at >= since)
            .group_by(func.date(ListingView.created_at))
        ).all()
    }
    daily = [DailyViews(date=str(since + timedelta(days=i)), views=per_day.get(str(since + timedelta(days=i)), 0))
             for i in range(30)]
    rating = _counts(db, [d.id])[d.id]
    return DealerDashboard(
        stale_listings=stale_listings(db, d),
        views_daily=daily,
        rating_avg=rating["rating_avg"],
        rating_count=rating["rating_count"],
        cars_total=sum(by_status.values()),
        cars_by_status=by_status,
        views_total=int(views),
        favorites_total=favs,
        offers_pending=offers,
        sold_30d=sold_30d,
        team_size=len(d.members),
        top_listings=price_service.annotate_cards([listing_service.to_card(r) for r in top], top),
    )


# ---------------------------------------------------------------- CSV bulk upload
# Column -> ListingCreate field. Headers are matched case-insensitively, ignoring spaces/underscores.
_COLUMNS = {
    "title": "title", "make": "make", "brand": "make", "model": "model", "year": "year",
    "mileage": "mileage", "km": "mileage", "kms": "mileage", "kmsdriven": "mileage", "kilometres": "mileage",
    "fueltype": "fuel_type", "fuel": "fuel_type", "transmission": "transmission", "gearbox": "transmission",
    "bodytype": "body_type", "body": "body_type", "condition": "condition", "color": "color", "colour": "color",
    "location": "location", "city": "location", "price": "price", "description": "description",
    "features": "features",
}
_REQUIRED = ("make", "model", "year", "mileage", "fuel_type", "transmission", "body_type", "condition", "color", "price")
_ENUM_ALIASES = {
    "auto": "automatic", "at": "automatic", "mt": "manual", "amt": "semi_automatic", "semiautomatic": "semi_automatic",
    "semi": "semi_automatic", "cvt": "automatic", "dct": "automatic", "ev": "electric",
    "estate": "wagon", "mpv": "minivan", "muv": "minivan", "truck": "pickup",
}


def _key(header: str) -> str:
    return re.sub(r"[\s_\-]+", "", header.strip().lower())


def _enum_value(v: str) -> str:
    v = re.sub(r"[\s\-]+", "_", v.strip().lower())
    return _ENUM_ALIASES.get(v.replace("_", ""), v)


def _number(v: str) -> str:
    return re.sub(r"[₹,\s]|rs\.?|inr|km", "", v.strip(), flags=re.I)


def _row_to_payload(raw: dict[str, str], default_location: str) -> dict[str, Any]:
    row = {k: (v or "").strip() for k, v in raw.items()}
    for field in _REQUIRED:
        if not row.get(field):
            raise ValueError(f"{field.replace('_', ' ')} is missing")
    for field in ("fuel_type", "transmission", "body_type", "condition"):
        row[field] = _enum_value(row[field])
    for field in ("year", "mileage"):
        cleaned = _number(row[field])
        if not cleaned.isdigit():
            raise ValueError(f"{field} must be a whole number")
        row[field] = int(cleaned)
    try:
        row["price"] = Decimal(_number(row["price"]))
    except InvalidOperation:
        raise ValueError("price must be a number") from None
    if not row.get("title"):
        row["title"] = f"{row['year']} {row['make']} {row['model']}"
    row["location"] = row.get("location") or default_location
    row["features"] = [f for f in re.split(r"[;|]", row.get("features", "")) if f.strip()]
    row.setdefault("description", "")
    return row


def _friendly(err: ValidationError) -> str:
    parts = []
    for e in err.errors():
        field = ".".join(str(p) for p in e["loc"]) or "row"
        parts.append(f"{field.replace('_', ' ')}: {e['msg'].removeprefix('Value error, ')}")
    return "; ".join(parts)


def import_csv(db: Session, user: User, upload: UploadFile, *, dry_run: bool) -> ImportResult:
    """Create one listing per valid CSV row; report the rows that couldn't be used.
    With dry_run, only check the file (nothing is saved)."""
    d = approved_dealership(user)
    if user.role == UserRole.BUYER:  # shouldn't happen (members become sellers), but stay safe
        raise ListingError("Only sellers can list cars", 403)
    raw = upload.file.read(MAX_CSV_BYTES + 1)
    if len(raw) > MAX_CSV_BYTES:
        raise ListingError("The CSV file must be 1 MB or smaller", 413)
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            text = raw.decode("cp1252")  # Excel on Windows
        except UnicodeDecodeError:
            raise ListingError("Save the file as CSV (UTF-8) and try again", 422) from None

    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise ListingError("The file is empty", 422)
    mapping = {h: _COLUMNS[_key(h)] for h in reader.fieldnames if h and _key(h) in _COLUMNS}
    missing = [f for f in _REQUIRED if f not in mapping.values()]
    if missing:
        raise ListingError(f"The CSV is missing these columns: {', '.join(missing)}. Download the template to see the format.", 422)

    errors: list[ImportRowError] = []
    valid: list[ListingCreate] = []
    seen = 0
    for raw_row in reader:
        index = reader.line_num  # the row number a spreadsheet shows (the header is row 1)
        row = {field: raw_row.get(header) or "" for header, field in mapping.items()}
        if not any(v.strip() for v in row.values()):
            continue  # blank line
        seen += 1
        if seen > settings.DEALER_IMPORT_MAX_ROWS:
            raise ListingError(f"At most {settings.DEALER_IMPORT_MAX_ROWS} cars per upload. Split the file and try again.", 422)
        try:
            valid.append(ListingCreate.model_validate(_row_to_payload(row, d.city)))
        except ValidationError as e:
            errors.append(ImportRowError(row=index, message=_friendly(e)))
        except ValueError as e:
            errors.append(ImportRowError(row=index, message=str(e)))

    if not valid and not errors:
        raise ListingError("The file has no cars in it", 422)
    if dry_run:
        return ImportResult(created=len(valid), created_ids=[], errors=errors)

    listings = [listing_service.build_listing(user, data) for data in valid]
    db.add_all(listings)
    db.commit()
    from app.services.engagement_service import alert_saved_searches

    alert_saved_searches(db, listings)
    return ImportResult(created=len(listings), created_ids=[x.id for x in listings], errors=errors)


# ---------------------------------------------------------------- public showroom
def list_public(db: Session, q: str | None, city: str | None, page: int, page_size: int) -> Page[DealershipPublic]:
    stmt = select(Dealership).where(Dealership.status == DealershipStatus.APPROVED)
    if q:
        stmt = stmt.where(Dealership.name.ilike(listing_service._like(q), escape="\\"))
    if city:
        stmt = stmt.where(Dealership.city.ilike(listing_service._like(city), escape="\\"))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(db.scalars(stmt.order_by(Dealership.name, Dealership.id).offset((page - 1) * page_size).limit(page_size)))
    counts = _counts(db, [r.id for r in rows])
    return Page[DealershipPublic](
        items=[DealershipPublic.model_validate(r).model_copy(update=counts[r.id]) for r in rows],
        total=total, page=page, page_size=page_size, pages=max(1, math.ceil(total / page_size)),
    )


def get_public(db: Session, slug: str) -> DealershipPublic:
    d = db.scalar(select(Dealership).where(Dealership.slug == slug))
    if d is None or d.status != DealershipStatus.APPROVED:
        raise ListingError("Dealer not found", 404)
    return to_public(db, d)


# ---------------------------------------------------------------- admin
def admin_list(db: Session, status: DealershipStatus | None, q: str | None, page: int, page_size: int) -> Page[AdminDealerRow]:
    stmt = select(Dealership)
    if status is not None:
        stmt = stmt.where(Dealership.status == status)
    if q:
        pattern = listing_service._like(q)
        stmt = stmt.where(or_(Dealership.name.ilike(pattern, escape="\\"), Dealership.city.ilike(pattern, escape="\\")))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(db.scalars(
        stmt.options(selectinload(Dealership.owner), selectinload(Dealership.members))
        .order_by(Dealership.created_at.desc(), Dealership.id.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ))
    cars = dict(db.execute(
        select(Listing.dealership_id, func.count()).where(Listing.dealership_id.in_([r.id for r in rows]))
        .group_by(Listing.dealership_id)
    ).all()) if rows else {}
    counts = _counts(db, [r.id for r in rows])
    return Page[AdminDealerRow](
        items=[
            AdminDealerRow(dealership=DealershipRead.model_validate(r).model_copy(update=counts[r.id]),
                           owner_name=r.owner.full_name, owner_email=r.owner.email,
                           members=len(r.members), cars=cars.get(r.id, 0))
            for r in rows
        ],
        total=total, page=page, page_size=page_size, pages=max(1, math.ceil(total / page_size)),
    )


def _get(db: Session, dealership_id: int) -> Dealership:
    d = db.get(Dealership, dealership_id)
    if d is None:
        raise ListingError("Dealer not found", 404)
    return d


def approve(db: Session, dealership_id: int) -> Dealership:
    d = _get(db, dealership_id)
    if d.status == DealershipStatus.APPROVED:
        return d
    first_time = d.approved_at is None
    d.status = DealershipStatus.APPROVED
    d.rejection_reason = None
    d.approved_at = d.approved_at or utcnow()
    for m in d.members:
        _ensure_seller(m.user)
    _notify_team(
        db, d,
        f"{d.name} is approved" if first_time else f"{d.name} is live again",
        "Your showroom page is live. Cars you list now appear under your dealership.",
    )
    db.commit()
    db.refresh(d)
    return d


def reject(db: Session, dealership_id: int, reason: str) -> Dealership:
    d = _get(db, dealership_id)
    if d.status != DealershipStatus.PENDING:
        raise ListingError("Only pending applications can be rejected. Suspend an approved dealer instead.", 409)
    d.status = DealershipStatus.REJECTED
    d.rejection_reason = reason
    _notify_team(db, d, f"Your dealer application for {d.name} was not approved", reason)
    db.commit()
    db.refresh(d)
    return d


def suspend(db: Session, dealership_id: int, reason: str) -> Dealership:
    d = _get(db, dealership_id)
    if d.status != DealershipStatus.APPROVED:
        raise ListingError("Only approved dealers can be suspended", 409)
    d.status = DealershipStatus.SUSPENDED
    d.rejection_reason = reason
    _notify_team(db, d, f"{d.name} has been suspended", reason)
    db.commit()
    db.refresh(d)
    return d


# ---------------------------------------------------------------- reviews
def _public_dealer(db: Session, slug: str) -> Dealership:
    d = db.scalar(select(Dealership).where(Dealership.slug == slug))
    if d is None or d.status != DealershipStatus.APPROVED:
        raise ListingError("Dealer not found", 404)
    return d


def _short_name(full_name: str) -> str:
    parts = full_name.split()
    if not parts:
        return "CarVypaar user"
    return parts[0] if len(parts) == 1 else f"{parts[0]} {parts[-1][0]}."


def _review_read(r: DealerReview, viewer: User | None) -> ReviewRead:
    return ReviewRead(id=r.id, rating=r.rating, comment=r.comment, reply=r.reply, author=_short_name(r.user.full_name),
                      is_mine=viewer is not None and r.user_id == viewer.id,
                      created_at=r.created_at, updated_at=r.updated_at)


def has_dealt_with(db: Session, user: User, d: Dealership) -> bool:
    """Did `user` contact this dealer about one of its cars (message, offer or test drive)?"""
    cars = select(Listing.id).where(Listing.dealership_id == d.id)
    for model, who in ((Message, Message.sender_id), (Offer, Offer.buyer_id), (TestDrive, TestDrive.buyer_id)):
        if db.scalar(select(model.id).where(who == user.id, model.listing_id.in_(cars)).limit(1)) is not None:
            return True
    return False


def _on_team(user: User | None, d: Dealership) -> bool:
    return user is not None and any(m.user_id == user.id for m in d.members)


def list_reviews(db: Session, slug: str, viewer: User | None) -> ReviewList:
    d = _public_dealer(db, slug)
    rows = list(db.scalars(
        select(DealerReview).where(DealerReview.dealership_id == d.id).options(selectinload(DealerReview.user))
        .order_by(DealerReview.created_at.desc(), DealerReview.id.desc()).limit(200)
    ))
    breakdown = {star: 0 for star in range(1, 6)}
    for r in rows:
        breakdown[r.rating] += 1
    summary = _counts(db, [d.id])[d.id]
    mine = next((r for r in rows if viewer is not None and r.user_id == viewer.id), None)
    is_team = _on_team(viewer, d)
    return ReviewList(
        rating_avg=summary["rating_avg"],
        rating_count=summary["rating_count"],
        breakdown=breakdown,
        items=[_review_read(r, viewer) for r in rows],
        mine=_review_read(mine, viewer) if mine else None,
        can_review=viewer is not None and not is_team and has_dealt_with(db, viewer, d),
        is_team=is_team,
    )


def save_review(db: Session, slug: str, user: User, data: ReviewCreate) -> ReviewRead:
    d = _public_dealer(db, slug)
    if _on_team(user, d):
        raise ListingError("You can't review your own dealership", 403)
    if not has_dealt_with(db, user, d):
        raise ListingError("You can review a dealer after contacting them about one of their cars", 403)
    review = db.scalar(select(DealerReview).where(DealerReview.dealership_id == d.id, DealerReview.user_id == user.id))
    is_new = review is None
    if review is None:
        review = DealerReview(dealership_id=d.id, user_id=user.id, rating=data.rating, comment=data.comment)
        db.add(review)
    else:
        review.rating, review.comment = data.rating, data.comment
    db.flush()
    if is_new:
        stars = "★" * data.rating + "☆" * (5 - data.rating)
        _notify_team(db, d, f"New review for {d.name}: {stars}", data.comment[:200], link=f"/dealers/{d.slug}#reviews")
    db.commit()
    db.refresh(review)
    return _review_read(review, user)


def delete_review(db: Session, slug: str, user: User) -> None:
    d = _public_dealer(db, slug)
    review = db.scalar(select(DealerReview).where(DealerReview.dealership_id == d.id, DealerReview.user_id == user.id))
    if review is None:
        raise ListingError("Review not found", 404)
    db.delete(review)
    db.commit()


def reply_to_review(db: Session, slug: str, user: User, review_id: int, reply: str) -> ReviewRead:
    d = _public_dealer(db, slug)
    if not _on_team(user, d):
        raise ListingError("Only the dealership's team can reply", 403)
    review = db.get(DealerReview, review_id)
    if review is None or review.dealership_id != d.id:
        raise ListingError("Review not found", 404)
    review.reply = reply
    notify(db, review.user_id, NotificationType.DEALER_REVIEW, title=f"{d.name} replied to your review",
           body=reply[:200], link=f"/dealers/{d.slug}#reviews")
    db.commit()
    db.refresh(review)
    return _review_read(review, user)


# ---------------------------------------------------------------- slow-moving stock
STALE_AFTER_DAYS = 30


def stale_listings(db: Session, d: Dealership, limit: int = 5) -> list[StaleListing]:
    """Live cars that haven't sold after a month, oldest first, each with a tip."""
    cutoff = utcnow() - timedelta(days=STALE_AFTER_DAYS)
    rows = list(db.scalars(
        select(Listing)
        .where(Listing.dealership_id == d.id, Listing.status == ListingStatus.ACTIVE, Listing.created_at <= cutoff)
        .options(*CARD_LOADS)
        .order_by(Listing.created_at.asc(), Listing.id.asc())
        .limit(limit)
    ))
    if not rows:
        return []
    favs = dict(db.execute(
        select(Favorite.listing_id, func.count()).where(Favorite.listing_id.in_([r.id for r in rows]))
        .group_by(Favorite.listing_id)
    ).all())
    cards = price_service.annotate_cards([listing_service.to_card(r) for r in rows], rows)
    out = []
    for card, r in zip(cards, rows, strict=True):
        days = (utcnow() - ensure_aware(r.created_at)).days
        saved = favs.get(r.id, 0)
        if card.image_count < 3:
            tip = "Add more photos: cars with 5+ photos get far more views."
        elif card.price_rating == "overpriced":
            tip = "Our AI thinks it's priced high. A small price cut alerts everyone who saved it."
        elif saved >= 3:
            tip = f"{saved} buyers saved it. A price drop notifies all of them right away."
        elif r.views_count < 30:
            tip = "Few buyers are finding it. Feature it, or try a live auction."
        else:
            tip = "People look but don't buy. Try a small price cut or a live auction."
        out.append(StaleListing(listing=card, days_listed=days, favorites=saved, tip=tip))
    return out


# ---------------------------------------------------------------- leads export
def leads_csv(db: Session, user: User) -> str:
    """Every offer, buyer message and test drive on the dealership's cars, as CSV."""
    d = approved_dealership(user)
    cars = select(Listing.id).where(Listing.dealership_id == d.id)
    team = {m.user_id for m in d.members}
    rows: list[tuple] = []
    for o in db.scalars(select(Offer).where(Offer.listing_id.in_(cars))
                        .options(selectinload(Offer.listing), selectinload(Offer.buyer))):
        rows.append((o.created_at, "Offer", o.listing.title, o.buyer.full_name, "",
                     f"{float(o.amount):.0f}", o.status.value, o.message or ""))
    seen: set[tuple[int, int]] = set()
    for m in db.scalars(select(Message).where(Message.listing_id.in_(cars), Message.sender_id.not_in(team))
                        .options(selectinload(Message.listing), selectinload(Message.sender))
                        .order_by(Message.created_at.asc())):
        key = (m.listing_id, m.sender_id)  # one row per buyer per car: their first message
        if key in seen:
            continue
        seen.add(key)
        rows.append((m.created_at, "Message", m.listing.title, m.sender.full_name, "", "", "", m.body))
    for t in db.scalars(select(TestDrive).where(TestDrive.listing_id.in_(cars))
                        .options(selectinload(TestDrive.listing), selectinload(TestDrive.buyer))):
        when = ensure_aware(t.scheduled_at).strftime("%Y-%m-%d %H:%M UTC")
        rows.append((t.created_at, "Test drive", t.listing.title, t.buyer.full_name, t.phone, "",
                     t.status.value, f"For {when}. {t.note or ''}".strip()))
    rows.sort(key=lambda r: ensure_aware(r[0]), reverse=True)

    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Date (UTC)", "Type", "Car", "Buyer", "Phone", "Offer (₹)", "Status", "Details"])
    for r in rows:
        # Spreadsheet apps run cells starting with = + - @ as formulas; neutralise buyer-written text.
        safe = [("'" + c) if isinstance(c, str) and c[:1] in ("=", "+", "-", "@") else c for c in r[1:]]
        w.writerow([ensure_aware(r[0]).strftime("%Y-%m-%d %H:%M"), *safe])
    return buf.getvalue()
