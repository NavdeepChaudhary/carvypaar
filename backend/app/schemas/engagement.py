"""Saved searches, listing reports, inspections and featuring."""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

from app.models.enums import ListingStatus, ReportReason, ReportStatus
from app.schemas.common import UtcDatetime
from app.schemas.listing import ListingCard, ListingFilters

# Filters a saved search may keep (paging and sorting aren't part of "what I'm looking for").
SAVED_FILTER_KEYS = (
    "q", "make", "model", "min_price", "max_price", "min_year", "max_year", "max_mileage", "fuel_type",
    "transmission", "body_type", "condition", "location", "listing_type", "dealer_only", "certified_only",
)
MAX_SAVED_SEARCHES = 20


class SavedSearchCreate(BaseModel):
    name: str | None = Field(default=None, max_length=120)
    filters: dict[str, Any]

    @field_validator("filters")
    @classmethod
    def _valid(cls, v: dict[str, Any]) -> dict[str, Any]:
        kept = {k: val for k, val in v.items() if k in SAVED_FILTER_KEYS and val not in (None, "", False, "false")}
        if not kept:
            raise ValueError("Pick at least one filter (make, budget, city...) to save a search")
        ListingFilters.model_validate(kept)  # reject bad values now rather than at alert time
        return kept


class SavedSearchRead(BaseModel):
    id: int
    name: str
    filters: dict[str, Any]
    created_at: UtcDatetime
    last_alert_at: UtcDatetime | None


class ReportCreate(BaseModel):
    reason: ReportReason
    details: str = Field(default="", max_length=1000)

    @field_validator("details", mode="before")
    @classmethod
    def _strip(cls, v: Any) -> Any:
        return v.strip() if isinstance(v, str) else ("" if v is None else v)


class ReportResolve(BaseModel):
    status: Literal["resolved", "dismissed"]
    resolution: str = Field(default="", max_length=500)


class AdminReportRow(BaseModel):
    id: int
    listing_id: int
    listing_title: str
    listing_status: ListingStatus
    reporter_name: str
    reporter_email: str
    reason: ReportReason
    details: str
    status: ReportStatus
    resolution: str | None
    open_reports_on_listing: int
    created_at: UtcDatetime


INSPECTION_AREAS = (
    "engine", "transmission", "brakes", "suspension", "tyres", "body_paint", "interior", "electricals", "documents",
)
Verdict = Literal["good", "fair", "attention"]


class InspectionIn(BaseModel):
    score: int = Field(ge=0, le=100)
    checklist: dict[str, Verdict]
    notes: str = Field(default="", max_length=3000)

    @field_validator("checklist")
    @classmethod
    def _areas(cls, v: dict[str, str]) -> dict[str, str]:
        unknown = set(v) - set(INSPECTION_AREAS)
        if unknown:
            raise ValueError(f"Unknown inspection areas: {', '.join(sorted(unknown))}")
        missing = [a for a in INSPECTION_AREAS if a not in v]
        if missing:
            raise ValueError(f"Rate every area (missing: {', '.join(missing)})")
        return {a: v[a] for a in INSPECTION_AREAS}


class FeatureRequest(BaseModel):
    days: int = Field(default=7, ge=1, le=30)


class StaleListing(BaseModel):
    listing: ListingCard
    days_listed: int
    favorites: int
    tip: str
