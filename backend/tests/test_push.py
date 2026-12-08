"""Web Push: config, (un)subscribing, delivery and pruning dead subscriptions."""
import pytest

from app.core.config import settings
from app.models import PushSubscription
from app.services import push_service
from tests.test_admin import h

SUB = {"endpoint": "https://fcm.googleapis.com/fcm/send/abc123", "keys": {"p256dh": "B" * 87, "auth": "A" * 22}}


@pytest.fixture()
def push_on(monkeypatch):
    public, private = push_service.generate_vapid_keys()
    monkeypatch.setattr(settings, "VAPID_PUBLIC_KEY", public)
    monkeypatch.setattr(settings, "VAPID_PRIVATE_KEY", private)
    return public


def test_off_without_keys(client, register_user):
    user = register_user("u@example.com")
    assert client.get("/api/push/config").json() == {"enabled": False, "public_key": None}
    assert client.post("/api/push/subscriptions", json=SUB, headers=h(user)).status_code == 503


def test_generated_keys_sign_vapid_claims(push_on):
    from py_vapid import Vapid

    vapid = Vapid.from_string(private_key=settings.VAPID_PRIVATE_KEY)
    headers = vapid.sign({"sub": settings.VAPID_SUBJECT, "aud": "https://fcm.googleapis.com"})
    assert headers["Authorization"].startswith("vapid t=")
    assert len(push_on) == 87  # 65-byte uncompressed P-256 point, base64url


def test_subscribe_deliver_and_prune(client, register_user, db_session, push_on, monkeypatch):
    user = register_user("u@example.com")
    other = register_user("o@example.com")
    assert client.get("/api/push/config").json() == {"enabled": True, "public_key": push_on}
    assert client.post("/api/push/subscriptions", json=SUB, headers=h(user)).status_code == 204
    assert client.post("/api/push/subscriptions", json={**SUB, "endpoint": "http://insecure"}, headers=h(user)).status_code == 422

    # The same browser signing in as someone else moves to that account.
    assert client.post("/api/push/subscriptions", json=SUB, headers=h(other)).status_code == 204
    subs = db_session.query(PushSubscription).all()
    assert len(subs) == 1 and subs[0].user_id == other["user"]["id"]

    sent: list[tuple[dict, str]] = []
    monkeypatch.setattr(push_service, "_send_one", lambda info, data: sent.append((info, data)) or None)
    n = push_service.deliver(other["user"]["id"], {"id": 7, "title": "Price drop", "body": "Now ₹9 lakh", "link": "/cars/3"})
    assert n == 1 and sent[0][0]["endpoint"] == SUB["endpoint"]
    assert '"url": "/cars/3"' in sent[0][1] and '"tag": "cv-7"' in sent[0][1]

    # A browser that uninstalled the app (410 Gone) is forgotten.
    monkeypatch.setattr(push_service, "_send_one", lambda info, data: 410)
    assert push_service.deliver(other["user"]["id"], {"title": "x"}) == 0
    db_session.expire_all()
    assert db_session.query(PushSubscription).count() == 0

    client.post("/api/push/subscriptions", json=SUB, headers=h(user))
    assert client.post("/api/push/subscriptions/remove", json={"endpoint": SUB["endpoint"]}, headers=h(user)).status_code == 204
    assert db_session.query(PushSubscription).count() == 0


def test_every_notification_is_pushed(client, register_user, push_on, monkeypatch):
    from tests.test_listings import create_car

    seller = register_user("seller@example.com", role="seller")
    buyer = register_user("buyer@example.com")
    queued: list[tuple[int, dict]] = []
    monkeypatch.setattr(push_service, "deliver_later", lambda uid, payload: queued.append((uid, payload)))
    car = create_car(client, seller["access_token"])
    client.post(f"/api/listings/{car['id']}/messages", json={"body": "Is it available?"}, headers=h(buyer))
    assert queued and queued[-1][0] == seller["user"]["id"] and queued[-1][1]["type"] == "message"


def test_keeps_only_the_newest_browsers(client, register_user, db_session, push_on, monkeypatch):
    monkeypatch.setattr(push_service, "MAX_SUBSCRIPTIONS_PER_USER", 2)
    user = register_user("u@example.com")
    for i in range(3):
        client.post("/api/push/subscriptions", json={**SUB, "endpoint": f"https://push.example/{i}"}, headers=h(user))
    assert sorted(s.endpoint for s in db_session.query(PushSubscription).all()) == ["https://push.example/1", "https://push.example/2"]


def test_cli_prints_a_key_pair(capsys):
    from app.cli import main

    assert main(["vapid-keys"]) == 0
    out = capsys.readouterr().out
    assert "VAPID_PUBLIC_KEY=" in out and "VAPID_PRIVATE_KEY=" in out
