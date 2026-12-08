"""Test drive booking schemas."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

from app.models.enums import TestDriveStatus
from app.schemas.common import UtcDatetime
from app.schemas.listing import DealershipBrief
from app.schemas.user import PublicUser, validate_phone


def _strip_or_none(v: Any) -> Any:
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


class TestDriveCreate(BaseModel):
    __test__ = False

    scheduled_at: datetime = Field(description="When the buyer would like to come (ISO 8601 with a time zone)")
    phone: str = Field(max_length=30)
    note: str | None = Field(default=None, max_length=500)

    _note = field_validator("note", mode="before")(_strip_or_none)

    @field_validator("scheduled_at")
    @classmethod
    def _aware(cls, v: datetime) -> datetime:
        return v if v.tzinfo else v.replace(tzinfo=timezone.utc)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        phone = validate_phone(v)
        if phone is None:
            raise ValueError("Add a phone number so the seller can confirm")
        return phone


class TestDriveUpdate(BaseModel):
    """Sellers confirm or decline (or cancel a confirmed one); buyers cancel."""

    __test__ = False

    status: Literal["confirmed", "declined", "cancelled"]
    seller_note: str | None = Field(default=None, max_length=500)

    _note = field_validator("seller_note", mode="before")(_strip_or_none)


class TestDriveRead(BaseModel):
    __test__ = False

    id: int
    listing_id: int
    listing_title: str
    cover_image: str | None
    location: str
    dealership: DealershipBrief | None
    buyer: PublicUser
    seller_name: str
    phone: str  # the buyer's
    contact_phone: str | None  # the dealership's showroom phone, for dealer cars
    scheduled_at: UtcDatetime
    note: str | None
    seller_note: str | None
    status: TestDriveStatus
    is_seller: bool  # True when the viewer is on the selling side
    created_at: UtcDatetime
    updated_at: UtcDatetime
