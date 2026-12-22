"""Forgot password: one-time emailed links, no account enumeration, sign-out everywhere."""
import re
from datetime import timedelta

import pytest

from app.core.config import settings
from app.core.security import utcnow
from app.models import PasswordResetToken
from app.services import email
from tests.test_password_auth import GOOD, login, sign_up


@pytest.fixture()
def outbox(monkeypatch):
    """Email 'on' with a fake SMTP: collects (to, subject, text) instead of sending."""
    sent: list[tuple[str, str, str]] = []
    for key, value in {"SMTP_HOST": "smtp.example.com", "SMTP_USERNAME": "u", "SMTP_PASSWORD": "p",
                       "EMAIL_FROM": "no-reply@example.com", "SITE_URL": "https://carvypaar.example"}.items():
        monkeypatch.setattr(settings, key, value)
    monkeypatch.setattr(email, "send", lambda to, subject, text, html=None: sent.append((to, subject, text)))
    return sent


def link_token(text: str) -> str:
    return re.search(r"reset-password\?token=([\w-]+)", text).group(1)


def forgot(client, address="asha@example.com"):
    return client.post("/api/auth/forgot-password", json={"email": address})


def reset(client, token, password="Fr3shStart!", confirm=None):
    return client.post("/api/auth/reset-password",
                       json={"token": token, "password": password, "confirm_password": confirm or password})


def test_reset_flow(client, outbox):
    sign_up(client)
    other_device = login(client).json()["refresh_token"]

    res = forgot(client, "ASHA@example.com")
    assert res.status_code == 202
    to, subject, text = outbox[-1]
    assert to == "asha@example.com" and "Reset" in subject
    assert "https://carvypaar.example/reset-password?token=" in text and "30 minutes" in text

    token = link_token(text)
    assert reset(client, token, "Fr3shStart!", "Fr3shStart?").status_code == 422  # confirm mismatch
    assert reset(client, token, "weak").status_code == 422
    done = reset(client, token)
    assert done.status_code == 200 and done.json()["user"]["email"] == "asha@example.com"

    assert login(client, password=GOOD["password"]).status_code == 401  # old password gone
    assert login(client, password="Fr3shStart!").status_code == 200
    assert client.post("/api/auth/refresh", json={"refresh_token": other_device}).status_code == 401  # signed out
    assert reset(client, token).status_code == 400  # one use only


def test_no_account_enumeration(client, outbox):
    sign_up(client)
    known, unknown = forgot(client), forgot(client, "stranger@example.com")
    assert known.status_code == unknown.status_code == 202
    assert known.json() == unknown.json()
    assert [to for to, *_ in outbox] == ["asha@example.com"]


def test_newer_link_cancels_older_and_links_expire(client, outbox, db_session):
    sign_up(client)
    forgot(client)
    first = link_token(outbox[-1][2])
    forgot(client)
    second = link_token(outbox[-1][2])
    assert reset(client, first).status_code == 400
    row = db_session.query(PasswordResetToken).filter(PasswordResetToken.used_at.is_(None)).one()
    row.expires_at = utcnow() - timedelta(minutes=1)
    db_session.commit()
    assert reset(client, second).status_code == 400
    assert reset(client, "x" * 43).status_code == 400


def test_google_only_account_can_set_a_password(client, outbox, register_user, db_session):
    from tests.test_password_auth import passwordless

    passwordless(register_user, db_session, "google-only@example.com")
    forgot(client, "google-only@example.com")
    assert reset(client, link_token(outbox[-1][2])).status_code == 200
    assert login(client, email="google-only@example.com", password="Fr3shStart!").status_code == 200


def test_reset_clears_lockout(client, outbox, monkeypatch):
    monkeypatch.setattr(settings, "LOGIN_LOCKOUT_ATTEMPTS", 2)
    sign_up(client)
    for _ in range(2):
        login(client, password="Wr0ngPass!")
    assert login(client).status_code == 429
    forgot(client)
    reset(client, link_token(outbox[-1][2]))
    assert login(client, password="Fr3shStart!").status_code == 200


def test_unavailable_without_email(client):
    assert client.get("/api/auth/providers").json()["password_reset"] is False
    assert forgot(client).status_code == 503


def test_captcha_guards_the_form(client, outbox, monkeypatch):
    from app.services import captcha

    monkeypatch.setattr(settings, "RECAPTCHA_SITE_KEY", "k")
    monkeypatch.setattr(settings, "RECAPTCHA_SECRET_KEY", "s")
    monkeypatch.setattr(captcha, "_ask_google", lambda token, ip: {"success": token == "ok"})
    sign_up(client, captcha_token="ok")
    assert forgot(client).status_code == 400
    assert client.post("/api/auth/forgot-password", json={"email": "asha@example.com", "captcha_token": "ok"}).status_code == 202


def test_email_failure_is_reported(client, monkeypatch):
    for key, value in {"SMTP_HOST": "smtp.example.com", "SMTP_USERNAME": "u", "SMTP_PASSWORD": "p",
                       "EMAIL_FROM": "no-reply@example.com"}.items():
        monkeypatch.setattr(settings, key, value)

    def broken(*a, **k):
        raise email.EmailError("down")

    monkeypatch.setattr(email, "send", broken)
    sign_up(client)
    assert forgot(client).status_code == 503


def test_smtp_sender(monkeypatch):
    """The real sender: STARTTLS on 587, login, one message with text and HTML parts."""
    import smtplib

    calls = []

    class FakeSMTP:
        def __init__(self, host, port, timeout):
            calls.append(("connect", host, port))
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def starttls(self, context): calls.append(("starttls",))
        def login(self, user, pw): calls.append(("login", user))
        def send_message(self, msg): calls.append(("send", msg["To"], msg["From"], msg.is_multipart()))

    for key, value in {"SMTP_HOST": "smtp.gmail.com", "SMTP_PORT": 587, "SMTP_USERNAME": "me@gmail.com",
                       "SMTP_PASSWORD": "app-pass", "EMAIL_FROM": "me@gmail.com"}.items():
        monkeypatch.setattr(settings, key, value)
    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    email.send("you@example.com", "Hi", "text", "<p>html</p>")
    assert calls == [("connect", "smtp.gmail.com", 587), ("starttls",), ("login", "me@gmail.com"),
                     ("send", "you@example.com", "CarVypaar <me@gmail.com>", True)]


def test_reset_link_proves_the_inbox_so_admin_emails_are_promoted(client, outbox, monkeypatch):
    monkeypatch.setattr(settings, "ADMIN_EMAILS", "asha@example.com")
    assert sign_up(client).json()["user"]["role"] == "buyer"
    forgot(client)
    user = reset(client, link_token(outbox[-1][2])).json()["user"]
    assert user["role"] == "admin" and user["is_verified"] is True
