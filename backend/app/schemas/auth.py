"""Auth request/response schemas."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from app.schemas.user import UserRead, validate_password_strength, validate_phone


class GoogleAuthRequest(BaseModel):
    """The ID token ("credential") Google Identity Services gives the browser."""

    credential: str = Field(min_length=20, max_length=8192)


class AuthProviders(BaseModel):
    google_client_id: str | None
    recaptcha_site_key: str | None = None
    password_reset: bool = False  # can the server email "forgot password" links?


def _friendly_email(v: str) -> str:
    """Validate an email address with a plain-language error (not the library's jargon)."""
    from email_validator import EmailNotValidError, validate_email

    try:
        return validate_email(v.strip(), check_deliverability=False).normalized.lower()
    except EmailNotValidError:
        raise ValueError("Enter a valid email address, like name@gmail.com") from None


class SignUpRequest(BaseModel):
    """Email + password sign-up from the website."""

    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(max_length=255)
    password: str = Field(max_length=128)
    confirm_password: str = Field(max_length=128)
    captcha_token: str | None = Field(default=None, max_length=4096)

    _strength = field_validator("password")(validate_password_strength)
    _email = field_validator("email")(_friendly_email)

    @field_validator("full_name")
    @classmethod
    def _clean_name(cls, v: str) -> str:
        v = " ".join(v.split())
        if len(v) < 2:
            raise ValueError("Enter your full name")
        return v

    @model_validator(mode="after")
    def _passwords_match(self) -> "SignUpRequest":
        if self.password != self.confirm_password:
            raise ValueError("Passwords don't match")
        return self


class ForgotPasswordRequest(BaseModel):
    email: str = Field(max_length=255)
    captcha_token: str | None = Field(default=None, max_length=4096)

    _email = field_validator("email")(_friendly_email)


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    password: str = Field(max_length=128)
    confirm_password: str = Field(max_length=128)

    _strength = field_validator("password")(validate_password_strength)

    @model_validator(mode="after")
    def _passwords_match(self) -> "ResetPasswordRequest":
        if self.password != self.confirm_password:
            raise ValueError("Passwords don't match")
        return self


class LoginRequest(BaseModel):
    email: str = Field(max_length=255)
    password: str = Field(min_length=1, max_length=128)
    captcha_token: str | None = Field(default=None, max_length=4096)

    _email = field_validator("email")(_friendly_email)


class RegisterRequest(BaseModel):
    """Used by `python -m app.cli create-admin`; people sign up through Clerk."""

    email: EmailStr
    password: str = Field(max_length=128)
    full_name: str = Field(min_length=2, max_length=120)
    # Admin accounts can never be self-registered; use `python -m app.cli create-admin`.
    role: Literal["buyer", "seller"] = "buyer"
    phone: str | None = Field(default=None, max_length=30)

    _strength = field_validator("password")(validate_password_strength)
    _phone = field_validator("phone")(validate_phone)

    @field_validator("email")
    @classmethod
    def _normalise_email(cls, v: str) -> str:
        return v.strip().lower()

    @field_validator("full_name")
    @classmethod
    def _strip_name(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Full name must be at least 2 characters")
        return v


class ClerkAuthRequest(BaseModel):
    """The session token Clerk's frontend SDK gives the browser (`getToken()`)."""

    token: str = Field(min_length=20, max_length=8192)


class RefreshRequest(BaseModel):
    """Optional body: browsers send the refresh token via httpOnly cookie instead."""

    refresh_token: str | None = Field(default=None, max_length=2048)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int  # seconds until access token expiry
    user: UserRead
