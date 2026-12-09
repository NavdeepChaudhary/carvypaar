"""Google reCAPTCHA v2 ("I'm not a robot") check for password sign-up and sign-in.

The browser shows Google's checkbox with RECAPTCHA_SITE_KEY (public) and sends us the token it
gets back; we confirm it with Google using RECAPTCHA_SECRET_KEY. Without a secret configured the
check is skipped (local development, tests), and the website hides the checkbox.
"""
from __future__ import annotations

import json
import logging
import urllib.error
import urllib.parse
import urllib.request

from app.core.config import settings
from app.services.auth_service import AuthError

logger = logging.getLogger("carvypaar.captcha")
VERIFY_URL = "https://www.google.com/recaptcha/api/siteverify"


def enabled() -> bool:
    return bool(settings.RECAPTCHA_SITE_KEY and settings.RECAPTCHA_SECRET_KEY)


def _ask_google(token: str, ip: str | None) -> dict:
    body = urllib.parse.urlencode({"secret": settings.RECAPTCHA_SECRET_KEY, "response": token, **({"remoteip": ip} if ip else {})})
    req = urllib.request.Request(VERIFY_URL, data=body.encode(), headers={"User-Agent": "CarVypaar-API/1.0"})
    with urllib.request.urlopen(req, timeout=8) as res:  # noqa: S310 (fixed https URL)
        return json.loads(res.read().decode())


def verify(token: str | None, ip: str | None) -> None:
    """Raise AuthError unless `token` is a fresh, valid reCAPTCHA answer (no-op when disabled)."""
    if not enabled():
        return
    if not token:
        raise AuthError("Please tick “I'm not a robot”", status_code=400)
    try:
        result = _ask_google(token, ip)
    except (urllib.error.URLError, TimeoutError, ValueError):
        logger.exception("Couldn't reach reCAPTCHA")
        raise AuthError("Couldn't check the captcha right now. Please try again.", status_code=503) from None
    if not result.get("success"):
        logger.info("reCAPTCHA rejected a token: %s", result.get("error-codes"))
        raise AuthError("The captcha expired or wasn't solved. Please tick “I'm not a robot” again.", status_code=400)
