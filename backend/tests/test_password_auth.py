"""Email + password sign-up and sign-in on the website: confirm password, captcha, lockout,
generic errors, and setting/changing a password from the profile."""
import pytest
from sqlalchemy import select

from app.core.config import settings
from app.models import User
from app.services import captcha
from tests.conftest import auth_header

GOOD = {"full_name": "  Asha   Verma ", "email": "Asha@Example.com", "password": "Gr1dStart!x", "confirm_password": "Gr1dStart!x"}


def sign_up(client, **overrides):
    return client.post("/api/auth/register", json={**GOOD, **overrides})


def login(client, email="asha@example.com", password="Gr1dStart!x", **extra):
    return client.post("/api/auth/login", json={"email": email, "password": password, **extra})


def test_sign_up_signs_in_and_password_login_works(client):
    res = sign_up(client)
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["user"]["email"] == "asha@example.com" and body["user"]["full_name"] == "Asha Verma"
    assert body["user"]["role"] == "buyer" and body["user"]["has_password"] is True
    assert "cv_refresh=" in res.headers["set-cookie"]
    assert login(client).status_code == 200
    assert login(client, email="ASHA@example.com").status_code == 200  # emails are case-insensitive


@pytest.mark.parametrize("bad, message", [
    ({"confirm_password": "Gr1dStart!y"}, "match"),
    ({"password": "short1", "confirm_password": "short1"}, "8 characters"),
    ({"password": "password123", "confirm_password": "password123"}, "too common"),
    ({"password": "onlyletters", "confirm_password": "onlyletters"}, "letter and one number"),
    ({"email": "not-an-email"}, "email"),
    ({"full_name": "A"}, "full_name"),
])
def test_sign_up_validation(client, bad, message):
    res = sign_up(client, **bad)
    assert res.status_code == 422
    assert message.lower() in res.text.lower()


def passwordless(register_user, db_session, email="google-only@example.com"):
    """An account that signs in only with Google/Clerk (no password of its own)."""
    from app.models import User

    tokens = register_user(email)
    user = db_session.get(User, tokens["user"]["id"])
    user.hashed_password = None
    db_session.commit()
    return tokens


def test_duplicate_email_and_generic_login_errors(client, register_user, db_session):
    sign_up(client)
    assert sign_up(client).status_code == 409
    # Wrong password, unknown email and a Google/Clerk-only account (no password) all look the same.
    passwordless(register_user, db_session)
    for res in (login(client, password="Wr0ngPass!"), login(client, email="nobody@example.com"),
                login(client, email="google-only@example.com")):
        assert res.status_code == 401 and res.json()["detail"] == "Incorrect email or password"


def test_lockout_after_repeated_failures(client, monkeypatch):
    monkeypatch.setattr(settings, "LOGIN_LOCKOUT_ATTEMPTS", 3)
    sign_up(client)
    for _ in range(3):
        assert login(client, password="Wr0ngPass!").status_code == 401
    locked = login(client)  # even the right password waits
    assert locked.status_code == 429 and "Try again" in locked.json()["detail"]


def test_typing_an_admin_email_never_makes_an_admin(client, monkeypatch):
    monkeypatch.setattr(settings, "ADMIN_EMAILS", "asha@example.com")
    assert sign_up(client).json()["user"]["role"] == "buyer"
    body = login(client).json()  # nor does signing in again
    assert body["user"]["role"] == "buyer"
    assert client.get("/api/admin/stats", headers=auth_header(body["access_token"])).status_code == 403


def test_verified_admin_email_is_promoted_on_password_sign_in(client, db_session, monkeypatch):
    sign_up(client)
    db_session.scalar(select(User).where(User.email == "asha@example.com")).is_verified = True
    db_session.commit()
    monkeypatch.setattr(settings, "ADMIN_EMAILS", "asha@example.com")
    assert login(client).json()["user"]["role"] == "admin"


def test_captcha_is_required_when_configured(client, monkeypatch):
    monkeypatch.setattr(settings, "RECAPTCHA_SITE_KEY", "site-key-123")
    monkeypatch.setattr(settings, "RECAPTCHA_SECRET_KEY", "secret-123")
    seen = []
    monkeypatch.setattr(captcha, "_ask_google", lambda token, ip: seen.append(token) or {"success": token == "good-token"})

    assert client.get("/api/auth/providers").json()["recaptcha_site_key"] == "site-key-123"
    assert sign_up(client).status_code == 400  # no captcha answer
    assert sign_up(client, captcha_token="forged").status_code == 400
    assert sign_up(client, captcha_token="good-token").status_code == 201
    assert login(client).status_code == 400
    assert login(client, captcha_token="good-token").status_code == 200
    assert seen.count("good-token") == 2


def test_captcha_off_without_keys(client):
    assert client.get("/api/auth/providers").json()["recaptcha_site_key"] is None
    assert sign_up(client).status_code == 201


def test_captcha_service_unreachable(client, monkeypatch):
    import urllib.error

    monkeypatch.setattr(settings, "RECAPTCHA_SITE_KEY", "k")
    monkeypatch.setattr(settings, "RECAPTCHA_SECRET_KEY", "s")

    def down(token, ip):
        raise urllib.error.URLError("offline")

    monkeypatch.setattr(captcha, "_ask_google", down)
    assert sign_up(client, captcha_token="x").status_code == 503


def test_set_and_change_password(client, register_user, db_session):
    # A Google/Clerk-only account sets a first password from the profile, then signs in with it.
    tokens = passwordless(register_user, db_session)
    headers = auth_header(tokens["access_token"])
    assert client.post("/api/users/me/password", json={"new_password": "weak"}, headers=headers).status_code == 422
    res = client.post("/api/users/me/password", json={"new_password": "N3wPassw0rd!"}, headers=headers)
    assert res.status_code == 200 and res.json()["user"]["has_password"] is True
    assert client.post("/api/auth/refresh").status_code == 200  # this device stays signed in
    res = login(client, email="google-only@example.com", password="N3wPassw0rd!")
    assert res.status_code == 200
    # Changing it now needs the current password.
    h2 = auth_header(res.json()["access_token"])
    assert client.post("/api/users/me/password", json={"new_password": "An0therOne!"}, headers=h2).status_code == 400
    assert client.post("/api/users/me/password", json={"current_password": "N3wPassw0rd!", "new_password": "N3wPassw0rd!"},
                       headers=h2).status_code == 400  # must differ
    assert client.post("/api/users/me/password", json={"current_password": "N3wPassw0rd!", "new_password": "An0therOne!"},
                       headers=h2).status_code == 200
    assert login(client, email="google-only@example.com", password="An0therOne!").status_code == 200
