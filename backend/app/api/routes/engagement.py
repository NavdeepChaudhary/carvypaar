"""Saved searches, similar cars, reports, featuring, and inspections (admin)."""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Query, Request, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_optional_user, require_admin
from app.core.rate_limit import limiter
from app.db.session import get_db
from app.models import ReportStatus, User
from app.schemas.common import Page
from app.schemas.engagement import (
    AdminReportRow,
    FeatureRequest,
    InspectionIn,
    ReportCreate,
    ReportResolve,
    SavedSearchCreate,
    SavedSearchRead,
)
from app.schemas.listing import InspectionRead, ListingCard, ListingDetail
from app.services import engagement_service as svc
from app.services import listing_service

router = APIRouter(tags=["engagement"])
admin = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


# ---------------------------------------------------------------- saved searches
@router.get("/saved-searches", response_model=list[SavedSearchRead])
def saved_searches(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[SavedSearchRead]:
    return [svc.to_saved_read(s) for s in svc.list_saved(db, user)]


@router.post("/saved-searches", response_model=SavedSearchRead, status_code=status.HTTP_201_CREATED)
@limiter.limit("30/hour")
def save_search(
    request: Request, payload: SavedSearchCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> SavedSearchRead:
    """Get notified when a new car matching these filters goes live."""
    return svc.to_saved_read(svc.save_search(db, user, payload))


@router.delete("/saved-searches/{search_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_search(search_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    svc.delete_search(db, user, search_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------- similar cars
@router.get("/listings/{listing_id}/similar", response_model=list[ListingCard])
def similar(
    listing_id: int, db: Session = Depends(get_db), viewer: User | None = Depends(get_optional_user)
) -> list[ListingCard]:
    listing = listing_service.get_visible_listing(db, listing_id, viewer)
    return listing_service.similar_listings(db, listing, viewer)


# ---------------------------------------------------------------- reports
@router.post("/listings/{listing_id}/report", status_code=status.HTTP_201_CREATED)
@limiter.limit("10/hour")
def report(
    request: Request,
    listing_id: int,
    payload: ReportCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, int]:
    listing = listing_service.get_visible_listing(db, listing_id, user)
    return {"id": svc.report(db, user, listing, payload).id}


@admin.get("/reports", response_model=Page[AdminReportRow])
def reports(
    status_: Literal["open", "resolved", "dismissed", "all"] = Query(default="open", alias="status"),
    page: int = Query(default=1, ge=1, le=10_000),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> Page[AdminReportRow]:
    return svc.admin_reports(db, None if status_ == "all" else ReportStatus(status_), page, page_size)


@admin.post("/reports/{report_id}", status_code=status.HTTP_204_NO_CONTENT)
def resolve(report_id: int, payload: ReportResolve, db: Session = Depends(get_db)) -> Response:
    svc.resolve_report(db, report_id, payload.status, payload.resolution)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------- featured
@router.post("/listings/{listing_id}/feature", response_model=ListingDetail)
def feature(
    listing_id: int, payload: FeatureRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> ListingDetail:
    """Show a car first in search for `days` days (verified dealers: 3 cars at a time; admins: any car)."""
    listing = listing_service.get_managed_listing(db, listing_id, user)
    svc.feature(db, user, listing, payload.days)
    return listing_service.to_detail(db, listing_service.get_listing(db, listing_id), user)  # type: ignore[arg-type]


@router.delete("/listings/{listing_id}/feature", response_model=ListingDetail)
def unfeature(listing_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> ListingDetail:
    listing = listing_service.get_managed_listing(db, listing_id, user)
    svc.unfeature(db, user, listing)
    return listing_service.to_detail(db, listing_service.get_listing(db, listing_id), user)  # type: ignore[arg-type]


# ---------------------------------------------------------------- inspections
@admin.put("/listings/{listing_id}/inspection", response_model=InspectionRead)
def inspect(
    listing_id: int, payload: InspectionIn, me: User = Depends(require_admin), db: Session = Depends(get_db)
) -> InspectionRead:
    """Record a CarVypaar inspection; the car shows a Certified badge."""
    listing = listing_service.get_managed_listing(db, listing_id, me)
    return InspectionRead.model_validate(svc.save_inspection(db, me, listing, payload))


@admin.delete("/listings/{listing_id}/inspection", status_code=status.HTTP_204_NO_CONTENT)
def uninspect(listing_id: int, me: User = Depends(require_admin), db: Session = Depends(get_db)) -> Response:
    svc.remove_inspection(db, listing_service.get_managed_listing(db, listing_id, me))
    return Response(status_code=status.HTTP_204_NO_CONTENT)
