"""Dealer account schemas: dealership profile, team, dashboard and CSV import."""
from __future__ import annotations

import re
from typing import Any

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models.enums import DealerRole, DealershipStatus
from app.schemas.common import UtcDatetime
from app.schemas.engagement import StaleListing
from app.schemas.listing import DealershipBrief, ListingCard
from app.schemas.user import clean_text, validate_phone

# Indian GSTIN: state code, PAN, entity number, 'Z', checksum character.
_GSTIN = re.compile(r"^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$")


def _gst(v: str | None) -> str | None:
    if v is None:
        return None
    v = v.strip().upper().replace(" ", "")
    if not v:
        return None
    if not _GSTIN.fullmatch(v):
        raise ValueError("Enter a valid 15-character GSTIN, e.g. 27ABCDE1234F1Z5")
    return v


def _website(v: str | None) -> str | None:
    if v is None or not v.strip():
        return None
    v = v.strip()
    if not re.match(r"^https?://", v, re.I):
        v = f"https://{v}"
    if not re.fullmatch(r"https?://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(:\d+)?(/\S*)?", v):
        raise ValueError("Enter a website address like www.example.com")
    return v


def _required_phone(v: str) -> str:
    phone = validate_phone(v)
    if phone is None:
        raise ValueError("A showroom phone number is required")
    return phone


class DealershipFields(BaseModel):
    """What a dealer fills in when applying (and can edit later)."""

    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(max_length=30)
    email: EmailStr | None = None
    address: str = Field(min_length=5, max_length=300)
    city: str = Field(min_length=2, max_length=120)
    gst_number: str | None = Field(default=None, max_length=20)
    website: str | None = Field(default=None, max_length=300)
    description: str = Field(default="", max_length=3000)

    _text = field_validator("name", "address", "city", mode="before")(clean_text)
    _phone = field_validator("phone")(_required_phone)
    _gst_v = field_validator("gst_number")(_gst)
    _web = field_validator("website")(_website)

    @field_validator("email", mode="before")
    @classmethod
    def _blank_email(cls, v: Any) -> Any:
        return None if isinstance(v, str) and not v.strip() else v

    @field_validator("description", mode="before")
    @classmethod
    def _desc(cls, v: Any) -> Any:
        return v.strip() if isinstance(v, str) else ("" if v is None else v)


class DealershipApply(DealershipFields):
    pass


class DealershipUpdate(BaseModel):
    """Partial update by the owner. Editing a rejected application re-submits it."""

    name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=30)
    email: EmailStr | None = None
    address: str | None = Field(default=None, min_length=5, max_length=300)
    city: str | None = Field(default=None, min_length=2, max_length=120)
    gst_number: str | None = Field(default=None, max_length=20)
    website: str | None = Field(default=None, max_length=300)
    description: str | None = Field(default=None, max_length=3000)

    _text = field_validator("name", "address", "city", mode="before")(clean_text)
    _gst_v = field_validator("gst_number")(_gst)
    _web = field_validator("website")(_website)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        return None if v is None else _required_phone(v)

    @field_validator("email", mode="before")
    @classmethod
    def _blank_email(cls, v: Any) -> Any:
        return None if isinstance(v, str) and not v.strip() else v


# ---------------------------------------------------------------- read models
class DealershipPublic(DealershipBrief):
    """The public showroom page."""

    phone: str
    email: str | None
    address: str
    website: str | None
    description: str
    approved_at: UtcDatetime | None
    created_at: UtcDatetime
    active_cars: int = 0
    sold_cars: int = 0
    rating_avg: float | None = None  # 1-5, one decimal; None until someone reviews
    rating_count: int = 0


class DealershipRead(DealershipPublic):
    """Everything, for the dealership's own team and admins."""

    status: DealershipStatus
    rejection_reason: str | None
    gst_number: str | None
    owner_id: int
    updated_at: UtcDatetime


class MemberRead(BaseModel):
    user_id: int
    full_name: str
    email: str
    avatar_url: str | None
    role: DealerRole
    joined_at: UtcDatetime
    listings: int


class InviteRead(BaseModel):
    """A pending invite, as the dealership's owner sees it."""

    id: int
    email: str
    created_at: UtcDatetime


class MyInvite(BaseModel):
    """A pending invite, as the invited person sees it."""

    id: int
    dealership: DealershipBrief
    invited_by: str | None
    created_at: UtcDatetime


class DealerMe(BaseModel):
    """GET /dealers/me: my dealership (if any), my role in it, and invites waiting for me."""

    dealership: DealershipRead | None
    role: DealerRole | None
    invites: list[MyInvite]


class TeamRead(BaseModel):
    members: list[MemberRead]
    invites: list[InviteRead]


class InviteCreate(BaseModel):
    email: EmailStr

    @field_validator("email", mode="before")
    @classmethod
    def _lower(cls, v: Any) -> Any:
        return v.strip().lower() if isinstance(v, str) else v


class DealerListingRow(BaseModel):
    listing: ListingCard
    listed_by: str  # the team member who added it
    offers_pending: int


class DailyViews(BaseModel):
    date: str  # YYYY-MM-DD (UTC)
    views: int


class DealerDashboard(BaseModel):
    cars_total: int
    cars_by_status: dict[str, int]
    views_total: int
    favorites_total: int
    offers_pending: int
    sold_30d: int
    team_size: int
    top_listings: list[ListingCard]  # most viewed active cars
    views_daily: list[DailyViews] = []
    stale_listings: list[StaleListing] = []  # live 30+ days, with a tip each  # new viewers per day, last 30 days, oldest first
    rating_avg: float | None = None
    rating_count: int = 0


class ImportRowError(BaseModel):
    row: int  # spreadsheet row number (the header is row 1)
    message: str


class ImportResult(BaseModel):
    created: int
    created_ids: list[int]
    errors: list[ImportRowError]


class AdminDealerRow(BaseModel):
    dealership: DealershipRead
    owner_name: str
    owner_email: str
    members: int
    cars: int


class ReasonRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)

    _clean = field_validator("reason", mode="before")(clean_text)


# ---------------------------------------------------------------- reviews
class ReviewCreate(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=1000)

    @field_validator("comment", mode="before")
    @classmethod
    def _strip(cls, v: Any) -> Any:
        return v.strip() if isinstance(v, str) else ("" if v is None else v)


class ReviewReplyRequest(BaseModel):
    reply: str = Field(min_length=1, max_length=1000)

    _clean = field_validator("reply", mode="before")(clean_text)


class ReviewRead(BaseModel):
    id: int
    rating: int
    comment: str
    reply: str | None
    author: str  # first name and last initial, e.g. "Meera B."
    is_mine: bool
    created_at: UtcDatetime
    updated_at: UtcDatetime


class ReviewList(BaseModel):
    rating_avg: float | None
    rating_count: int
    breakdown: dict[int, int]  # stars -> how many
    items: list[ReviewRead]
    mine: ReviewRead | None
    # Whether the viewer may post a review: signed in, not on the team, and has contacted the dealer.
    can_review: bool
    is_team: bool  # the viewer works at this dealership (may reply to reviews)
