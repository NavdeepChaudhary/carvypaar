"""Saved-search alerts, listing reports, featured cars, and CarVypaar inspections (certified).

Errors are ListingError (status code + message), which app.main turns into JSON.
"""
from __future__ import annotations

import math
from urllib.parse import urlencode
from collections.abc import Iterable
from datetime import timedelta

from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.security import utcnow
from app.models import (
    Listing,
    ListingInspection,
    ListingReport,
    ListingStatus,
    NotificationType,
    ReportStatus,
    SavedSearch,
    User,
    UserRole,
)
from app.schemas.common import Page
from app.schemas.engagement import (
    MAX_SAVED_SEARCHES,
    AdminReportRow,
    InspectionIn,
    ReportCreate,
    SavedSearchCreate,
    SavedSearchRead,
)
from app.schemas.listing import ListingFilters
from app.services.listing_service import (
    ListingError,
    _apply_filters,
    approved_dealership_id,
    is_admin,
    is_owner,
    seller_side_ids,
)
from app.services.notification_service import notify

MAX_FEATURED_PER_DEALER = 3
MAX_ALERT_SEARCHES = 5000  # safety cap per batch of new cars


# ---------------------------------------------------------------- saved searches
def _describe(filters: dict) -> str:
    """A readable default name: "Hyundai Creta · up to ₹10,00,000 · Delhi"."""
    parts = [" ".join(str(filters[k]) for k in ("make", "model") if filters.get(k))]
    if filters.get("q"):
        parts.append(f"“{filters['q']}”")
    if filters.get("body_type"):
        parts.append(str(filters["body_type"]).upper() if filters["body_type"] == "suv" else str(filters["body_type"]).title())
    if filters.get("fuel_type"):
        parts.append(str(filters["fuel_type"]).title())
    if filters.get("max_price"):
        parts.append(f"up to ₹{float(filters['max_price']):,.0f}")
    if filters.get("min_year"):
        parts.append(f"{filters['min_year']} or newer")
    if filters.get("location"):
        parts.append(str(filters["location"]).title())
    name = " · ".join(p for p in parts if p)
    return (name or "My search")[:120]


def to_saved_read(s: SavedSearch) -> SavedSearchRead:
    return SavedSearchRead(id=s.id, name=s.name, filters=s.filters, created_at=s.created_at, last_alert_at=s.last_alert_at)


def list_saved(db: Session, user: User) -> list[SavedSearch]:
    return list(db.scalars(select(SavedSearch).where(SavedSearch.user_id == user.id).order_by(SavedSearch.id.desc())))


def save_search(db: Session, user: User, data: SavedSearchCreate) -> SavedSearch:
    existing = list_saved(db, user)
    if any(s.filters == data.filters for s in existing):
        raise ListingError("You've already saved this search", 409)
    if len(existing) >= MAX_SAVED_SEARCHES:
        raise ListingError(f"You can save up to {MAX_SAVED_SEARCHES} searches. Delete one first.", 409)
    s = SavedSearch(user_id=user.id, name=(data.name or "").strip() or _describe(data.filters), filters=data.filters)
    db.add(s)
    db.commit()
    db.refresh(s)
    return s


def delete_search(db: Session, user: User, search_id: int) -> None:
    s = db.get(SavedSearch, search_id)
    if s is None or s.user_id != user.id:
        raise ListingError("Saved search not found", 404)
    db.delete(s)
    db.commit()


def alert_saved_searches(db: Session, listings: Iterable[Listing]) -> int:
    """Notify buyers whose saved searches match cars that just went live (one notification per
    search per batch). Call after the cars are committed as ACTIVE. Returns notifications sent."""
    live = [x for x in listings if x.status == ListingStatus.ACTIVE]
    if not live:
        return 0
    ids = [x.id for x in live]
    sellers: set[int] = set()
    for x in live:
        sellers |= seller_side_ids(x)
    sent = 0
    searches = db.scalars(select(SavedSearch).order_by(SavedSearch.id).limit(MAX_ALERT_SEARCHES))
    for s in searches:
        if s.user_id in sellers:
            continue
        try:
            f = ListingFilters.model_validate(s.filters)
        except ValidationError:
            continue
        matches = list(db.scalars(
            _apply_filters(select(Listing).where(Listing.id.in_(ids), Listing.status == ListingStatus.ACTIVE), f)
            .order_by(Listing.id)
        ))
        if not matches:
            continue
        first = matches[0]
        more = f" and {len(matches) - 1} more" if len(matches) > 1 else ""
        notify(db, s.user_id, NotificationType.SAVED_SEARCH,
               title=f"New match for “{s.name}”",
               body=f"{first.year} {first.make} {first.model}, ₹{float(first.price):,.0f} in {first.location}{more}.",
               link=f"/cars/{first.id}" if len(matches) == 1 else f"/cars?{urlencode(s.filters)}",
               data={"saved_search_id": s.id, "listing_ids": [m.id for m in matches]})
        s.last_alert_at = utcnow()
        sent += 1
    if sent:
        db.commit()
    return sent


# ---------------------------------------------------------------- reports
def report(db: Session, user: User, listing: Listing, data: ReportCreate) -> ListingReport:
    if is_owner(listing, user):
        raise ListingError("You can't report your own listing", 403)
    open_one = db.scalar(select(ListingReport.id).where(
        ListingReport.listing_id == listing.id, ListingReport.reporter_id == user.id, ListingReport.status == ReportStatus.OPEN))
    if open_one:
        raise ListingError("You've already reported this car. Our team is looking into it.", 409)
    r = ListingReport(listing_id=listing.id, reporter_id=user.id, reason=data.reason, details=data.details)
    db.add(r)
    db.flush()
    for admin_id in db.scalars(select(User.id).where(User.role == UserRole.ADMIN, User.is_active.is_(True))):
        notify(db, admin_id, NotificationType.LISTING_REPORT,
               title=f"Listing reported: {listing.title}",
               body=f"{data.reason.value.replace('_', ' ').capitalize()}. {data.details[:150]}".strip(),
               link="/admin?tab=reports", data={"report_id": r.id, "listing_id": listing.id})
    db.commit()
    db.refresh(r)
    return r


def admin_reports(db: Session, status: ReportStatus | None, page: int, page_size: int) -> Page[AdminReportRow]:
    stmt = select(ListingReport)
    if status is not None:
        stmt = stmt.where(ListingReport.status == status)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(db.scalars(
        stmt.options(selectinload(ListingReport.listing), selectinload(ListingReport.reporter))
        .order_by(ListingReport.created_at.desc(), ListingReport.id.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ))
    open_counts = dict(db.execute(
        select(ListingReport.listing_id, func.count())
        .where(ListingReport.listing_id.in_([r.listing_id for r in rows]), ListingReport.status == ReportStatus.OPEN)
        .group_by(ListingReport.listing_id)
    ).all()) if rows else {}
    return Page[AdminReportRow](
        items=[AdminReportRow(
            id=r.id, listing_id=r.listing_id, listing_title=r.listing.title, listing_status=r.listing.status,
            reporter_name=r.reporter.full_name, reporter_email=r.reporter.email, reason=r.reason, details=r.details,
            status=r.status, resolution=r.resolution, open_reports_on_listing=open_counts.get(r.listing_id, 0),
            created_at=r.created_at,
        ) for r in rows],
        total=total, page=page, page_size=page_size, pages=max(1, math.ceil(total / page_size)),
    )


def resolve_report(db: Session, report_id: int, status: str, resolution: str) -> None:
    r = db.get(ListingReport, report_id)
    if r is None:
        raise ListingError("Report not found", 404)
    r.status = ReportStatus(status)
    r.resolution = resolution.strip() or None
    db.commit()


# ---------------------------------------------------------------- featured
def feature(db: Session, user: User, listing: Listing, days: int) -> Listing:
    if listing.status != ListingStatus.ACTIVE:
        raise ListingError("Only live cars can be featured", 409)
    if not is_admin(user):
        dealership_id = approved_dealership_id(user)
        if dealership_id is None or listing.dealership_id != dealership_id:
            raise ListingError("Featuring is available to verified dealers for their own cars", 403)
        now = utcnow()
        active = db.scalar(select(func.count()).select_from(Listing).where(
            Listing.dealership_id == dealership_id, Listing.featured_until > now, Listing.id != listing.id)) or 0
        if active >= MAX_FEATURED_PER_DEALER:
            raise ListingError(f"You can feature up to {MAX_FEATURED_PER_DEALER} cars at a time. Stop featuring one first.", 409)
    listing.featured_until = utcnow() + timedelta(days=days)
    db.commit()
    return listing


def unfeature(db: Session, user: User, listing: Listing) -> Listing:
    if not (is_admin(user) or is_owner(listing, user)):
        raise ListingError("You can only manage your own listings", 403)
    listing.featured_until = None
    db.commit()
    return listing


# ---------------------------------------------------------------- inspections (certified)
def save_inspection(db: Session, admin: User, listing: Listing, data: InspectionIn) -> ListingInspection:
    insp = listing.inspection
    first = insp is None
    if insp is None:
        insp = ListingInspection(listing_id=listing.id, inspector_id=admin.id, score=data.score,
                                 checklist=data.checklist, notes=data.notes)
        db.add(insp)
    else:
        insp.score, insp.checklist, insp.notes, insp.inspector_id = data.score, data.checklist, data.notes, admin.id
    if first:
        for user_id in sorted(seller_side_ids(listing)):
            notify(db, user_id, NotificationType.SYSTEM,
                   title=f"Your {listing.year} {listing.make} {listing.model} is CarVypaar Certified",
                   body=f"It passed inspection with a score of {data.score}/100. Buyers now see a Certified badge.",
                   link=f"/cars/{listing.id}", data={"listing_id": listing.id})
    db.commit()
    db.refresh(insp)
    return insp


def remove_inspection(db: Session, listing: Listing) -> None:
    if listing.inspection is None:
        raise ListingError("This car has no inspection report", 404)
    db.delete(listing.inspection)
    db.commit()
