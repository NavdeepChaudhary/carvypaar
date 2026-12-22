"""Forgot password: email a one-time link, then set a new password with it.

* The reply to "send me a link" is the same whether or not the email has an account, so the
  form can't be used to find out who is registered.
* Tokens are 32 random bytes; only their SHA-256 is stored. A link works once, for
  PASSWORD_RESET_MINUTES, and asking again cancels older links.
* Resetting signs the account out everywhere (every refresh token is revoked).
* Works for accounts made with Google too: they can set a password this way.
"""
from __future__ import annotations

import hashlib
import logging
import secrets
from datetime import timedelta
from html import escape

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import ensure_aware, hash_password, utcnow
from app.models import PasswordResetToken, User
from app.services import email
from app.services.auth_service import AuthError, get_user_by_email, promote_if_listed_admin, revoke_all_user_tokens

logger = logging.getLogger("carvypaar.reset")


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def request_reset(db: Session, address: str) -> None:
    """Email a reset link if the account exists and is active; silently do nothing otherwise."""
    user = get_user_by_email(db, address)
    if user is None or not user.is_active:
        return
    now = utcnow()
    db.execute(update(PasswordResetToken)
               .where(PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None))
               .values(used_at=now))  # only the newest link works
    token = secrets.token_urlsafe(32)
    db.add(PasswordResetToken(user_id=user.id, token_hash=_hash(token),
                              expires_at=now + timedelta(minutes=settings.PASSWORD_RESET_MINUTES)))
    db.commit()

    link = f"{settings.site_url}/reset-password?token={token}"
    minutes = settings.PASSWORD_RESET_MINUTES
    first = user.full_name.split()[0] if user.full_name else "there"
    text = (
        f"Hi {first},\n\nSomeone (hopefully you) asked to reset the password for your CarVypaar account.\n\n"
        f"Set a new password here (the link works once, for {minutes} minutes):\n{link}\n\n"
        "If you didn't ask for this, ignore this email: your password stays the same.\n\n— CarVypaar"
    )
    html = (
        f"<p>Hi {escape(first)},</p><p>Someone (hopefully you) asked to reset the password for your CarVypaar account.</p>"
        f'<p><a href="{escape(link)}" style="display:inline-block;background:#ffc107;color:#0b1630;padding:12px 20px;'
        f'border-radius:10px;font-weight:bold;text-decoration:none">Set a new password</a></p>'
        f"<p>The link works once, for {minutes} minutes. If you didn't ask for this, ignore this email: "
        "your password stays the same.</p><p>— CarVypaar</p>"
    )
    try:
        email.send(user.email, "Reset your CarVypaar password", text, html)
    except email.EmailError:
        logger.warning("Password reset email to user %s failed", user.id)
        raise AuthError("We couldn't send the email right now. Please try again in a few minutes.", status_code=503) from None


def reset(db: Session, token: str, new_password: str) -> User:
    row = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token_hash == _hash(token)))
    if row is None or row.used_at is not None or ensure_aware(row.expires_at) < utcnow():
        raise AuthError("This reset link is invalid or has expired. Ask for a new one.", status_code=400)
    user = db.get(User, row.user_id)
    if user is None or not user.is_active:
        raise AuthError("This reset link is invalid or has expired. Ask for a new one.", status_code=400)
    row.used_at = utcnow()
    user.hashed_password = hash_password(new_password)
    user.is_verified = True  # the link was emailed: this person controls the inbox
    promote_if_listed_admin(user)
    db.commit()
    revoke_all_user_tokens(db, user.id)  # sign out everywhere: whoever had the old password is out
    return user
