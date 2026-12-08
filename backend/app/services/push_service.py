"""Web Push: notifications on the phone or desktop even when CarVypaar isn't open.

Turned on by setting VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (make a pair with
`python -m app.cli vapid-keys`). Without them everything here is a no-op, and the website
hides the "phone notifications" switch.

Every in-app notification (see notification_service) is also pushed to each browser the user
turned notifications on in. Sending happens on a small background thread pool so a slow push
service never delays an API response. Subscriptions the push service reports as gone
(HTTP 404/410) are deleted.
"""
from __future__ import annotations

import base64
import json
import logging
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db import session as session_module
from app.models import PushSubscription, User

logger = logging.getLogger("carvypaar.push")
_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="webpush")
MAX_SUBSCRIPTIONS_PER_USER = 10


def enabled() -> bool:
    return bool(settings.VAPID_PUBLIC_KEY and settings.VAPID_PRIVATE_KEY)


def generate_vapid_keys() -> tuple[str, str]:
    """A new (public, private) key pair, both base64url without padding."""
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec

    key = ec.generate_private_key(ec.SECP256R1())
    private = key.private_numbers().private_value.to_bytes(32, "big")
    public = key.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)

    def b64(b: bytes) -> str:
        return base64.urlsafe_b64encode(b).rstrip(b"=").decode()

    return b64(public), b64(private)


# ---------------------------------------------------------------- subscriptions
def subscribe(db: Session, user: User, endpoint: str, p256dh: str, auth: str, user_agent: str | None) -> None:
    existing = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == endpoint))
    if existing is not None:  # same browser: (re)attach it to whoever is signed in now
        existing.user_id, existing.p256dh, existing.auth = user.id, p256dh, auth
    else:
        mine = list(db.scalars(select(PushSubscription).where(PushSubscription.user_id == user.id)
                               .order_by(PushSubscription.created_at.asc(), PushSubscription.id.asc())))
        for old in mine[: max(0, len(mine) - MAX_SUBSCRIPTIONS_PER_USER + 1)]:
            db.delete(old)  # keep the newest few browsers
        db.add(PushSubscription(user_id=user.id, endpoint=endpoint, p256dh=p256dh, auth=auth,
                                user_agent=(user_agent or "")[:255] or None))
    db.commit()


def unsubscribe(db: Session, user: User, endpoint: str) -> None:
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == endpoint,
                                                   PushSubscription.user_id == user.id))
    if sub is not None:
        db.delete(sub)
        db.commit()


# ---------------------------------------------------------------- sending
def _payload(notification: dict[str, Any]) -> str:
    return json.dumps({
        "title": notification.get("title") or "CarVypaar",
        "body": (notification.get("body") or "")[:300],
        "url": notification.get("link") or "/",
        "tag": f"cv-{notification.get('id', '')}",
    })


def _send_one(sub_info: dict[str, Any], data: str) -> int | None:
    """Send one push. Returns the HTTP status on failure, None on success."""
    from pywebpush import WebPushException, webpush

    try:
        webpush(subscription_info=sub_info, data=data, vapid_private_key=settings.VAPID_PRIVATE_KEY,
                vapid_claims={"sub": settings.VAPID_SUBJECT}, ttl=24 * 3600, timeout=10)
        return None
    except WebPushException as e:
        return e.response.status_code if e.response is not None else 0


def deliver(user_id: int, notification: dict[str, Any]) -> int:
    """Push one notification to every browser of `user_id`. Returns how many were sent."""
    if not enabled():
        return 0
    data = _payload(notification)
    sent = 0
    with session_module.SessionLocal() as db:
        for sub in list(db.scalars(select(PushSubscription).where(PushSubscription.user_id == user_id))):
            status = _send_one({"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}}, data)
            if status is None:
                sent += 1
            elif status in (404, 410):  # the browser unsubscribed or the app was uninstalled
                db.delete(sub)
            else:
                logger.warning("Web push to user %s failed with status %s", user_id, status)
        db.commit()
    return sent


def deliver_later(user_id: int, notification: dict[str, Any]) -> None:
    """Fire-and-forget: called right after a notification is committed."""
    if not enabled():
        return
    try:
        _pool.submit(_safe_deliver, user_id, notification)
    except RuntimeError:  # pool shut down (interpreter exiting)
        pass


def _safe_deliver(user_id: int, notification: dict[str, Any]) -> None:
    try:
        deliver(user_id, notification)
    except Exception:  # a push failure must never surface anywhere
        logger.exception("Web push delivery failed")
