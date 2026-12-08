"""Saved searches (alerts for new matching cars), listing reports, and inspection reports."""
from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import JSON, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, enum_column
from app.models.enums import ReportReason, ReportStatus

if TYPE_CHECKING:
    from app.models.car import Listing
    from app.models.user import User


class SavedSearch(Base):
    """A buyer's search filters, e.g. {"make": "Hyundai", "max_price": 1000000, "location": "Delhi"}.
    When a new car that matches goes live, the buyer is notified."""

    __tablename__ = "saved_searches"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    filters: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    last_alert_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    user: Mapped[User] = relationship()


class ListingReport(TimestampMixin, Base):
    """"Report this listing": a user flags a car (scam, wrong details...) for the admins."""

    __tablename__ = "listing_reports"

    id: Mapped[int] = mapped_column(primary_key=True)
    listing_id: Mapped[int] = mapped_column(ForeignKey("listings.id", ondelete="CASCADE"), index=True)
    reporter_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    reason: Mapped[ReportReason] = mapped_column(enum_column(ReportReason))
    details: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[ReportStatus] = mapped_column(
        enum_column(ReportStatus), default=ReportStatus.OPEN, server_default=ReportStatus.OPEN.value, index=True
    )
    resolution: Mapped[str | None] = mapped_column(String(500))  # what the admin did

    listing: Mapped[Listing] = relationship()
    reporter: Mapped[User] = relationship()


class ListingInspection(TimestampMixin, Base):
    """A CarVypaar inspection of a car. While one exists the car shows a "Certified" badge."""

    __tablename__ = "listing_inspections"

    id: Mapped[int] = mapped_column(primary_key=True)
    listing_id: Mapped[int] = mapped_column(ForeignKey("listings.id", ondelete="CASCADE"), unique=True)
    inspector_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    score: Mapped[int] = mapped_column(Integer)  # 0-100
    # Area -> "good" | "fair" | "attention", e.g. {"engine": "good", "tyres": "fair"}
    checklist: Mapped[dict[str, str]] = mapped_column(JSON, default=dict)
    notes: Mapped[str] = mapped_column(Text, default="")

    listing: Mapped[Listing] = relationship(back_populates="inspection")
