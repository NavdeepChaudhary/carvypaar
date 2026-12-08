"""Dealer accounts: a dealership (the business), its team members and pending invites.

A dealership is applied for by one user (its owner) and goes live once an admin approves
it. Every member can manage all of the dealership's cars; only the owner edits the
business details and the team. A user belongs to at most one dealership.
"""
from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, enum_column
from app.models.enums import DealerRole, DealershipStatus

if TYPE_CHECKING:
    from app.models.car import Listing
    from app.models.user import User


class Dealership(TimestampMixin, Base):
    __tablename__ = "dealerships"

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    slug: Mapped[str] = mapped_column(String(140), unique=True, index=True)  # public URL: /dealers/<slug>
    phone: Mapped[str] = mapped_column(String(30))
    email: Mapped[str | None] = mapped_column(String(255))  # business contact, shown publicly
    address: Mapped[str] = mapped_column(String(300))
    city: Mapped[str] = mapped_column(String(120), index=True)
    gst_number: Mapped[str | None] = mapped_column(String(15))  # private: owner and admins only
    website: Mapped[str | None] = mapped_column(String(300))
    description: Mapped[str] = mapped_column(Text, default="")
    logo_url: Mapped[str | None] = mapped_column(String(500))
    logo_key: Mapped[str | None] = mapped_column(String(500))  # storage key, to delete the old file
    status: Mapped[DealershipStatus] = mapped_column(
        enum_column(DealershipStatus),
        default=DealershipStatus.PENDING,
        server_default=DealershipStatus.PENDING.value,
        index=True,
    )
    rejection_reason: Mapped[str | None] = mapped_column(String(500))  # also the suspension reason
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    owner: Mapped[User] = relationship(foreign_keys=[owner_id])
    members: Mapped[list[DealershipMember]] = relationship(
        back_populates="dealership", cascade="all, delete-orphan", passive_deletes=True,
        order_by="DealershipMember.id",
    )
    invites: Mapped[list[DealershipInvite]] = relationship(
        back_populates="dealership", cascade="all, delete-orphan", passive_deletes=True,
        order_by="DealershipInvite.id",
    )
    listings: Mapped[list[Listing]] = relationship(back_populates="dealership", passive_deletes=True)

    @property
    def is_approved(self) -> bool:
        return self.status == DealershipStatus.APPROVED

    def __repr__(self) -> str:
        return f"<Dealership id={self.id} {self.name!r} {self.status}>"


class DealershipMember(Base):
    __tablename__ = "dealership_members"

    id: Mapped[int] = mapped_column(primary_key=True)
    dealership_id: Mapped[int] = mapped_column(ForeignKey("dealerships.id", ondelete="CASCADE"), index=True)
    # unique: one dealership per user
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    role: Mapped[DealerRole] = mapped_column(enum_column(DealerRole), default=DealerRole.STAFF)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    dealership: Mapped[Dealership] = relationship(back_populates="members")
    user: Mapped[User] = relationship(back_populates="dealer_membership")


class DealershipInvite(Base):
    """An invitation for whoever signs in with `email` to join the team. They accept it from
    their dealer page; nobody is added to a dealership without saying yes."""

    __tablename__ = "dealership_invites"
    __table_args__ = (UniqueConstraint("dealership_id", "email", name="uq_dealership_invites_dealership_email"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    dealership_id: Mapped[int] = mapped_column(ForeignKey("dealerships.id", ondelete="CASCADE"), index=True)
    email: Mapped[str] = mapped_column(String(255), index=True)  # stored lower-cased
    invited_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    dealership: Mapped[Dealership] = relationship(back_populates="invites")


class DealerReview(TimestampMixin, Base):
    """A buyer's 1-5 star rating of a dealership, with an optional comment. One per buyer per
    dealership (posting again updates it). Only buyers who contacted the dealer about a car
    (message, offer or test drive) may review, which keeps out drive-by fake reviews."""

    __tablename__ = "dealer_reviews"
    __table_args__ = (
        UniqueConstraint("dealership_id", "user_id", name="uq_dealer_reviews_dealership_user"),
        CheckConstraint("rating >= 1 AND rating <= 5", name="rating_range"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    dealership_id: Mapped[int] = mapped_column(ForeignKey("dealerships.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    rating: Mapped[int] = mapped_column(Integer)
    comment: Mapped[str] = mapped_column(Text, default="")
    # The dealer's public reply, if any.
    reply: Mapped[str | None] = mapped_column(Text)

    user: Mapped[User] = relationship()
