"""/api/car-photo: fill in the sell form from a photo of the car or its RC."""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile

from app.api.deps import require_roles
from app.core.rate_limit import limiter
from app.models import User, UserRole
from app.schemas.car_photo import CarPhotoResult, CarPhotoStatus
from app.services import car_photo
from app.services.images import process_upload

router = APIRouter(prefix="/car-photo", tags=["listings"])


@router.get("", response_model=CarPhotoStatus)
def status() -> CarPhotoStatus:
    """Whether the sell form should offer it (it needs ANTHROPIC_API_KEY)."""
    return CarPhotoStatus(enabled=car_photo.enabled())


@router.post("", response_model=CarPhotoResult)
@limiter.limit("6/minute;40/day")  # each call costs money
def read_photo(
    request: Request,
    file: UploadFile = File(...),
    _user: User = Depends(require_roles(UserRole.SELLER, UserRole.ADMIN)),
) -> CarPhotoResult:
    """Read the number plate, make, model, colour and body type. The photo isn't stored."""
    if not car_photo.enabled():
        raise HTTPException(status_code=404, detail="Photo reading is turned off")
    image = process_upload(file)
    try:
        return car_photo.read(image)
    except car_photo.CarPhotoError as e:
        # 500, not 502/503: the website retries those while the server wakes, and each try is billed.
        raise HTTPException(status_code=500, detail=str(e)) from None
