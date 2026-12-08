"""/api/dealers: dealer accounts (apply, team, dashboard, CSV upload) and public showrooms.
Admin review lives under /api/admin/dealers (see admin.py)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_optional_user
from app.core.rate_limit import limiter
from app.db.session import get_db
from app.models import ListingStatus, User
from app.schemas.common import Page
from app.schemas.dealer import (
    DealerDashboard,
    DealerListingRow,
    DealerMe,
    DealershipApply,
    DealershipPublic,
    DealershipRead,
    DealershipUpdate,
    ImportResult,
    InviteCreate,
    InviteRead,
    ReviewCreate,
    ReviewList,
    ReviewRead,
    ReviewReplyRequest,
    TeamRead,
)
from app.services import dealer_service as svc

router = APIRouter(prefix="/dealers", tags=["dealers"])


# ---------------------------------------------------------------- my dealership
@router.get("/me", response_model=DealerMe)
def read_me(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> DealerMe:
    """My dealership and my role in it, or the invites waiting for me if I'm not in one."""
    return svc.me(db, user)


@router.post("/apply", response_model=DealershipRead, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/hour")
def apply(
    request: Request, payload: DealershipApply, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> DealershipRead:
    """Apply for a dealer account. It goes live once an admin approves it."""
    return svc.to_read(db, svc.apply(db, user, payload))


@router.patch("/me", response_model=DealershipRead)
def update_me(
    payload: DealershipUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> DealershipRead:
    """Owner only. Editing a rejected application sends it back for review."""
    return svc.to_read(db, svc.update_details(db, user, payload))


@router.post("/me/logo", response_model=DealershipRead)
@limiter.limit("20/hour")
def upload_logo(
    request: Request,
    file: UploadFile = File(..., description="JPEG/PNG/WebP"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DealershipRead:
    return svc.to_read(db, svc.set_logo(db, user, file))


@router.get("/me/dashboard", response_model=DealerDashboard)
def dashboard(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> DealerDashboard:
    return svc.dashboard(db, user)


@router.get("/me/listings", response_model=list[DealerListingRow])
def listings(
    status_: ListingStatus | None = Query(default=None, alias="status"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[DealerListingRow]:
    """Every car of the dealership, whoever on the team listed it."""
    return svc.dealer_listings(db, user, status_)


@router.get("/me/private-listings")
def private_listings(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, int]:
    """How many of my own cars aren't in the showroom yet (listed before joining)."""
    return {"count": svc.private_listing_count(db, user)}


@router.post("/me/claim-listings")
def claim_listings(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, int]:
    """Move my private listings into the dealership's showroom."""
    return {"moved": svc.claim_listings(db, user)}


@router.get("/me/leads.csv", response_class=Response)
def leads_csv(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    """Every offer, buyer message and test drive on the dealership's cars, as a spreadsheet."""
    return Response(
        content="\ufeff" + svc.leads_csv(db, user),  # BOM so Excel reads ₹ and Hindi names correctly
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="carvypaar-leads.csv"'},
    )


@router.post("/me/import", response_model=ImportResult)
@limiter.limit("20/hour")
def import_csv(
    request: Request,
    file: UploadFile = File(..., description="CSV with one car per row"),
    dry_run: bool = Query(default=False, description="Only check the file; save nothing"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ImportResult:
    return svc.import_csv(db, user, file, dry_run=dry_run)


# ---------------------------------------------------------------- team
@router.get("/me/team", response_model=TeamRead)
def team(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> TeamRead:
    return svc.team(db, user)


@router.post("/me/invites", response_model=InviteRead, status_code=status.HTTP_201_CREATED)
@limiter.limit("30/hour")
def invite(
    request: Request, payload: InviteCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> InviteRead:
    inv = svc.invite(db, user, payload.email)
    return InviteRead(id=inv.id, email=inv.email, created_at=inv.created_at)


@router.delete("/me/invites/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
def cancel_invite(invite_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    svc.cancel_invite(db, user, invite_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/me/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(user_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    """Owner only. Their dealership cars stay in the showroom, under the owner's name."""
    svc.remove_member(db, user, user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/me/leave", status_code=status.HTTP_204_NO_CONTENT)
def leave(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    svc.leave(db, user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/invites/{invite_id}/accept", response_model=DealershipRead)
def accept_invite(invite_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> DealershipRead:
    return svc.to_read(db, svc.accept_invite(db, user, invite_id))


@router.post("/invites/{invite_id}/decline", status_code=status.HTTP_204_NO_CONTENT)
def decline_invite(invite_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    svc.decline_invite(db, user, invite_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------- public
@router.get("", response_model=Page[DealershipPublic])
def directory(
    q: str | None = Query(default=None, max_length=100),
    city: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1, le=10_000),
    page_size: int = Query(default=24, ge=1, le=48),
    db: Session = Depends(get_db),
) -> Page[DealershipPublic]:
    """Verified dealers, A to Z."""
    return svc.list_public(db, q.strip() if q else None, city.strip() if city else None, page, page_size)


@router.get("/{slug}", response_model=DealershipPublic)
def showroom(slug: str, db: Session = Depends(get_db)) -> DealershipPublic:
    """A verified dealer's public profile. Its cars: GET /api/listings?dealership_id=<id>."""
    return svc.get_public(db, slug)


# ---------------------------------------------------------------- reviews
@router.get("/{slug}/reviews", response_model=ReviewList)
def reviews(slug: str, db: Session = Depends(get_db), viewer: User | None = Depends(get_optional_user)) -> ReviewList:
    return svc.list_reviews(db, slug, viewer)


@router.put("/{slug}/reviews", response_model=ReviewRead)
@limiter.limit("10/hour")
def save_review(
    request: Request, slug: str, payload: ReviewCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> ReviewRead:
    """Rate a dealer you've contacted about a car. Posting again updates your review."""
    return svc.save_review(db, slug, user, payload)


@router.delete("/{slug}/reviews", status_code=status.HTTP_204_NO_CONTENT)
def delete_review(slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    svc.delete_review(db, slug, user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{slug}/reviews/{review_id}/reply", response_model=ReviewRead)
def reply_review(
    slug: str, review_id: int, payload: ReviewReplyRequest,
    user: User = Depends(get_current_user), db: Session = Depends(get_db),
) -> ReviewRead:
    """The dealer's public reply under a review (anyone on its team)."""
    return svc.reply_to_review(db, slug, user, review_id, payload.reply)
