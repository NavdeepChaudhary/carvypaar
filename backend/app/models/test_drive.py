"""Test drive bookings: a buyer asks for a time to see and drive a car; the seller confirms."""
from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, enum_column
from app.models.enums import TestDriveStatus

if TYPE_CHECKING:
    from app.models.car import Listing
    from app.models.user import User


class TestDrive(TimestampMixin, Base):
    __tablename__ = "test_drives"
    __table_args__ = (Index("ix_test_drives_listing_status", "listing_id", "status"),)
    __test__ = False  # not a pytest test class, despite the name

    id: Mapped[int] = mapped_column(primary_key=True)
    listing_id: Mapped[int] = mapped_column(ForeignKey("listings.id", ondelete="CASCADE"), index=True)
    buyer_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    phone: Mapped[str] = mapped_column(String(30))  # so the seller can call to confirm
    note: Mapped[str | None] = mapped_column(String(500))  # from the buyer
    seller_note: Mapped[str | None] = mapped_column(String(500))  # e.g. "Ask for Anil at the front desk"
    status: Mapped[TestDriveStatus] = mapped_column(
        enum_column(TestDriveStatus), default=TestDriveStatus.REQUESTED,
        server_default=TestDriveStatus.REQUESTED.value,
    )

    listing: Mapped[Listing] = relationship()
    buyer: Mapped[User] = relationship()
