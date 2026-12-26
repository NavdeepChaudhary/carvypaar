"""What we could read from a seller's photo. Missing values mean "not visible"."""
from datetime import date
from typing import Literal

from pydantic import BaseModel

from app.models.enums import BodyType, FuelType


class CarPhotoStatus(BaseModel):
    enabled: bool


class CarPhotoResult(BaseModel):
    image_type: Literal["car", "rc", "other"]
    plate: str | None = None
    make: str | None = None
    model: str | None = None
    color: str | None = None
    body_type: BodyType | None = None
    fuel_type: FuelType | None = None
    year: int | None = None  # of manufacture
    # Only from an RC:
    variant: str | None = None
    registration_date: date | None = None
    owner_number: int | None = None
    engine_cc: int | None = None
    seats: int | None = None
    valid_until: date | None = None
    unclear: list[str] = []  # printed, but hard to read: the seller should check these
