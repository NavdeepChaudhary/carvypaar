"""/api/push: turn phone/desktop (Web Push) notifications on or off for this browser."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.rate_limit import limiter
from app.db.session import get_db
from app.models import User
from app.services import push_service

router = APIRouter(prefix="/push", tags=["push"])


class PushKeys(BaseModel):
    p256dh: str = Field(min_length=20, max_length=200)
    auth: str = Field(min_length=8, max_length=100)


class SubscriptionIn(BaseModel):
    """The browser's PushSubscription.toJSON()."""

    endpoint: str = Field(min_length=10, max_length=1000, pattern=r"^https://")
    keys: PushKeys


class EndpointIn(BaseModel):
    endpoint: str = Field(min_length=10, max_length=1000)


class PushConfig(BaseModel):
    enabled: bool
    public_key: str | None


@router.get("/config", response_model=PushConfig)
def config() -> PushConfig:
    """Whether push is set up on this server, and the key browsers subscribe with."""
    on = push_service.enabled()
    return PushConfig(enabled=on, public_key=settings.VAPID_PUBLIC_KEY if on else None)


@router.post("/subscriptions", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit("30/hour")
def subscribe(
    request: Request, payload: SubscriptionIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> Response:
    if not push_service.enabled():
        return Response(status_code=status.HTTP_503_SERVICE_UNAVAILABLE)
    push_service.subscribe(db, user, payload.endpoint, payload.keys.p256dh, payload.keys.auth,
                           request.headers.get("user-agent"))
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/subscriptions/remove", status_code=status.HTTP_204_NO_CONTENT)
def unsubscribe(payload: EndpointIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    push_service.unsubscribe(db, user, payload.endpoint)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
