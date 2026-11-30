"""Loyalty wallet responses."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict

from app.schemas.common import Money, UtcDatetime


class LoyaltyEntryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    points: int  # + credit, - held or spent
    kind: str  # welcome | hold | refund | redeem
    description: str
    listing_id: int | None
    offer_id: int | None
    auction_id: int | None
    created_at: UtcDatetime


class WalletRead(BaseModel):
    balance: int
    rupee_value: Money
    step_points: int  # points are used in whole steps of this many points...
    step_rupees: int  # ...each worth this many rupees off a car
    entries: list[LoyaltyEntryRead]
