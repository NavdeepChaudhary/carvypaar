"""Sending email (password reset links) over SMTP: Gmail, Brevo, or any provider.

Configure SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD and EMAIL_FROM. Without them, email
is off: in development the message is written to the log instead (so the flow can be tried
locally), and in production the website hides "Forgot password?".
"""
from __future__ import annotations

import logging
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr

from app.core.config import settings

logger = logging.getLogger("carvypaar.email")


class EmailError(Exception):
    pass


def enabled() -> bool:
    return bool(settings.SMTP_HOST and settings.SMTP_USERNAME and settings.SMTP_PASSWORD and settings.EMAIL_FROM)


def available() -> bool:
    """Can the website offer email features? (Real SMTP, or the development log fallback.)"""
    return enabled() or settings.ENVIRONMENT == "development"


def send(to: str, subject: str, text: str, html: str | None = None) -> None:
    if not enabled():
        if settings.ENVIRONMENT == "development":
            logger.warning("Email is off (no SMTP settings). Would send to %s: %s\n%s", to, subject, text)
            return
        raise EmailError("Email isn't set up on this server")
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = formataddr(("CarVypaar", settings.EMAIL_FROM))
    msg["To"] = to
    msg.set_content(text)
    if html:
        msg.add_alternative(html, subtype="html")
    try:
        if settings.SMTP_PORT == 465:
            with smtplib.SMTP_SSL(settings.SMTP_HOST, 465, context=ssl.create_default_context(), timeout=15) as s:
                s.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
                s.send_message(msg)
        else:
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as s:
                s.starttls(context=ssl.create_default_context())
                s.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
                s.send_message(msg)
    except (smtplib.SMTPException, OSError) as exc:
        logger.exception("Couldn't send email to %s", to)
        raise EmailError("Couldn't send the email") from exc
