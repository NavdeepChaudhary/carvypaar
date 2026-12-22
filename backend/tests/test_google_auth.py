"""Google sign-in (the website). Tokens are real RS256 JWTs signed with a test key; only the JWKS
lookup is replaced, so signature, audience, issuer, expiry and email checks all run for real."""
import time
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from sqlalchemy import select

from app.core.config import settings
from app.models import User
from app.services import google_auth
from tests.conftest import auth_header

CLIENT_ID = "1234567890-test.apps.googleusercontent.com"
GOOGLE_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
ATTACKER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture(autouse=True)
def google_enabled(monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", CLIENT_ID)
    fake_jwks = SimpleNamespace(get_signing_key_from_jwt=lambda token: SimpleNamespace(key=GOOGLE_KEY.public_key()))
    monkeypatch.setattr(google_auth, "_jwks_client", lambda: fake_jwks)


def google_token(key=GOOGLE_KEY, **overrides) -> str:
    now = int(time.time())
    claims = {
        "iss": "https://accounts.google.com", "aud": CLIENT_ID, "sub": "google-uid-1",
        "email": "Speed.Racer@gmail.com", "email_verified": True, "name": "Speed Racer",
        "picture": "https://lh3.googleusercontent.com/a/photo", "iat": now, "exp": now + 3600,
    }
    claims.update(overrides)
    return jwt.encode({k: v for k, v in claims.items() if v is not None}, key, algorithm="RS256")


def sign_in(client, token):
    return client.post("/api/auth/google", json={"credential": token})


def test_providers_endpoint(client, monkeypatch):
    assert client.get("/api/auth/providers").json()["google_client_id"] == CLIENT_ID
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", None)
    assert client.get("/api/auth/providers").json()["google_client_id"] is None
    assert sign_in(client, google_token()).status_code == 503


def test_first_sign_in_creates_account(client, db_session):
    res = sign_in(client, google_token())
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["access_token"] and "cv_refresh=" in res.headers["set-cookie"]
    user = body["user"]
    assert user["email"] == "speed.racer@gmail.com" and user["full_name"] == "Speed Racer"
    assert user["role"] == "buyer" and user["is_verified"] is True and user["has_google"] is True
    # The session works like any other, and the refresh cookie keeps it alive.
    assert client.get("/api/users/me", headers=auth_header(body["access_token"])).json()["id"] == user["id"]
    assert client.post("/api/auth/refresh").status_code == 200
    # Signing in again finds the same account (by Google's stable `sub`), even if the email changed.
    again = sign_in(client, google_token(email="renamed@gmail.com"))
    assert again.json()["user"]["id"] == user["id"]
    assert db_session.scalar(select(User).where(User.google_sub == "google-uid-1")).email == "speed.racer@gmail.com"


def test_links_existing_clerk_account_by_verified_email(client, register_user):
    """Accounts made through Clerk keep their role, listings and everything else."""
    existing = register_user("speed.racer@gmail.com", role="seller")
    res = sign_in(client, google_token())
    assert res.status_code == 200
    user = res.json()["user"]
    assert user["id"] == existing["user"]["id"] and user["role"] == "seller" and user["has_google"] is True


def test_admin_emails_are_promoted(client, monkeypatch):
    monkeypatch.setattr(settings, "ADMIN_EMAILS", "speed.racer@gmail.com")
    assert sign_in(client, google_token()).json()["user"]["role"] == "admin"


def test_google_takes_over_an_account_someone_else_opened_with_this_email(client, monkeypatch):
    """An attacker signs up first with the owner's email. When the real owner arrives with Google,
    the attacker's password and session must die, or they'd share the (admin) account."""
    monkeypatch.setattr(settings, "ADMIN_EMAILS", "speed.racer@gmail.com")
    pw = {"email": "speed.racer@gmail.com", "password": "Gr1dStart!x"}
    attacker = client.post("/api/auth/register", json={**pw, "confirm_password": pw["password"], "full_name": "Not Them"})
    assert attacker.status_code == 201 and attacker.json()["user"]["role"] == "buyer"
    client.cookies.clear()

    owner = sign_in(client, google_token()).json()["user"]
    assert owner["id"] == attacker.json()["user"]["id"] and owner["role"] == "admin" and owner["has_password"] is False
    client.cookies.clear()
    assert client.post("/api/auth/login", json=pw).status_code == 401
    assert client.post("/api/auth/refresh", json={"refresh_token": attacker.json()["refresh_token"]}).status_code == 401


def test_email_already_linked_to_other_google_account(client):
    sign_in(client, google_token(sub="google-uid-1"))
    assert sign_in(client, google_token(sub="google-uid-2")).status_code == 409  # same email, other Google account


@pytest.mark.parametrize("bad", [
    {"key": ATTACKER_KEY},                        # forged signature
    {"aud": "someone-elses-client-id"},           # token minted for another app
    {"iss": "https://evil.example"},              # not Google
    {"exp": int(time.time()) - 120},              # expired
    {"sub": None},                                # required claim missing
])
def test_rejects_invalid_tokens(client, bad):
    key = bad.pop("key", GOOGLE_KEY)
    assert sign_in(client, google_token(key=key, **bad)).status_code == 401


def test_rejects_unverified_email(client):
    assert sign_in(client, google_token(email_verified=False)).status_code == 403


def test_rejects_garbage_and_alg_none(client):
    assert sign_in(client, "x" * 50).status_code == 401
    unsigned = jwt.encode({"iss": "accounts.google.com", "aud": CLIENT_ID, "sub": "1", "email": "a@b.co",
                           "email_verified": True, "iat": int(time.time()), "exp": int(time.time()) + 60}, None, algorithm="none")
    assert sign_in(client, unsigned).status_code == 401


def test_deactivated_user_cannot_sign_in_with_google(client, db_session):
    uid = sign_in(client, google_token()).json()["user"]["id"]
    user = db_session.get(User, uid)
    user.is_active = False
    db_session.commit()
    assert sign_in(client, google_token()).status_code == 403


def test_first_sign_in_gets_welcome_points(client):
    body = sign_in(client, google_token()).json()
    wallet = client.get("/api/users/me/wallet", headers=auth_header(body["access_token"]))
    assert wallet.status_code == 200 and wallet.json()["balance"] > 0
