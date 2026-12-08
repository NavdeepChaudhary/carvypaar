"""Test drive bookings: POST /api/listings/{id}/test-drives, GET/PATCH /api/test-drives."""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.rate_limit import limiter
from app.db.session import get_db
from app.models import User
from app.schemas.test_drive import TestDriveCreate, TestDriveRead, TestDriveUpdate
from app.services import listing_service
from app.services import test_drive_service as svc

router = APIRouter(tags=["test drives"])


@router.post("/listings/{listing_id}/test-drives", response_model=TestDriveRead, status_code=status.HTTP_201_CREATED)
@limiter.limit("10/hour")
def book(
    request: Request,
    listing_id: int,
    payload: TestDriveCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TestDriveRead:
    """Ask the seller for a test drive at a given time; they confirm or decline."""
    listing = listing_service.get_visible_listing(db, listing_id, user)
    return svc.to_read(svc.book(db, user, listing, payload), user)


@router.get("/test-drives", response_model=list[TestDriveRead])
def list_test_drives(
    box: Literal["received", "sent"] = "received",
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[TestDriveRead]:
    """`received`: bookings for my (or my dealership's) cars. `sent`: ones I asked for."""
    return [svc.to_read(td, user) for td in svc.list_for(db, user, box)]


@router.patch("/test-drives/{test_drive_id}", response_model=TestDriveRead)
def update(
    test_drive_id: int, payload: TestDriveUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> TestDriveRead:
    return svc.to_read(svc.update(db, user, test_drive_id, payload.status, payload.seller_note), user)
