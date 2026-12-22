"""Pluggable file storage.

`StorageBackend` is the interface. `LocalStorage` writes to UPLOAD_DIR and is served by
FastAPI at /uploads, so it needs a disk that survives deploys. `CloudinaryStorage` keeps
photos in Cloudinary, for hosts whose disk is wiped (Render's free plan). Set CLOUDINARY_URL
to use it. For another service, implement the same three methods and return it from
`get_storage()`; no route code changes.
"""
from __future__ import annotations

import hashlib
import json
import logging
import time
import urllib.error
import urllib.request
import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from urllib.parse import unquote, urlsplit

from app.core.config import settings

logger = logging.getLogger("carvypaar.storage")


# Keys with this prefix point at images hosted elsewhere (e.g. seed data on
# Unsplash); they are never written or deleted by a storage backend.
EXTERNAL_PREFIX = "external:"


def is_external(key: str) -> bool:
    return key.startswith(EXTERNAL_PREFIX)


def delete_quietly(key: str) -> None:
    """Delete a stored file, skipping external keys and swallowing I/O errors."""
    if is_external(key):
        return
    try:
        get_storage().delete(key)
    except OSError:
        pass


@dataclass(frozen=True)
class StoredFile:
    key: str  # backend-specific identifier, persisted for later deletion
    url: str  # public URL the frontend can render


class StorageBackend(ABC):
    @abstractmethod
    def save(self, data: bytes, *, extension: str, folder: str = "") -> StoredFile:
        """Persist bytes under a new random name and return its key + URL."""

    @abstractmethod
    def delete(self, key: str) -> None:
        """Remove a stored file. Must not raise if the file is already gone."""

    @abstractmethod
    def url_for(self, key: str) -> str:
        """Public URL for a stored key."""


class LocalStorage(StorageBackend):
    def __init__(self, root: str | Path, public_base_url: str, url_prefix: str = "/uploads") -> None:
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)
        self.public_base_url = public_base_url.rstrip("/")
        self.url_prefix = url_prefix

    def _safe_path(self, key: str) -> Path:
        """Resolve a key inside root, rejecting path traversal (e.g. '../../etc')."""
        path = (self.root / key).resolve()
        if self.root not in path.parents:
            raise ValueError("Invalid storage key")
        return path

    def save(self, data: bytes, *, extension: str, folder: str = "") -> StoredFile:
        ext = extension.lower().lstrip(".")
        if not ext.isalnum() or len(ext) > 5:
            raise ValueError("Invalid file extension")
        safe_folder = "/".join(p for p in folder.split("/") if p and p not in (".", "..") and p.isalnum())
        key = f"{safe_folder}/{uuid.uuid4().hex}.{ext}" if safe_folder else f"{uuid.uuid4().hex}.{ext}"
        path = self._safe_path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return StoredFile(key=key, url=self.url_for(key))

    def delete(self, key: str) -> None:
        try:
            path = self._safe_path(key)
        except ValueError:
            return
        path.unlink(missing_ok=True)
        # Tidy up now-empty folders (e.g. uploads/listings/37/), never the root itself.
        parent = path.parent
        while parent != self.root and self.root in parent.parents:
            try:
                parent.rmdir()  # only succeeds when empty
            except OSError:
                break
            parent = parent.parent

    def url_for(self, key: str) -> str:
        return f"{self.public_base_url}{self.url_prefix}/{key}"


class StorageError(OSError):
    """The storage service refused a file or couldn't be reached."""


class CloudinaryStorage(StorageBackend):
    """Photos in Cloudinary, through its signed upload API (no SDK needed)."""

    TIMEOUT_SECONDS = 30

    def __init__(self, cloudinary_url: str) -> None:
        parts = urlsplit(cloudinary_url.strip())
        if parts.scheme != "cloudinary" or not (parts.username and parts.password and parts.hostname):
            raise ValueError("CLOUDINARY_URL must look like cloudinary://<api_key>:<api_secret>@<cloud_name>")
        self.api_key = unquote(parts.username)
        self._secret = unquote(parts.password)
        # Not parts.hostname: that lower-cases the cloud name.
        self.cloud = parts.netloc.rpartition("@")[2]

    def _sign(self, params: dict[str, str]) -> dict[str, str]:
        payload = "&".join(f"{k}={params[k]}" for k in sorted(params))
        signature = hashlib.sha1((payload + self._secret).encode()).hexdigest()  # noqa: S324 - Cloudinary's scheme
        return {**params, "api_key": self.api_key, "signature": signature}

    def _post(self, action: str, fields: dict[str, str], file: tuple[str, bytes] | None = None) -> dict[str, object]:
        boundary = uuid.uuid4().hex
        body = b"".join(
            f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
            for k, v in fields.items()
        )
        if file is not None:
            name, data = file
            body += (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{name}"\r\n'
                     "Content-Type: application/octet-stream\r\n\r\n").encode() + data + b"\r\n"
        body += f"--{boundary}--\r\n".encode()
        request = urllib.request.Request(  # noqa: S310 - fixed https:// address
            f"https://api.cloudinary.com/v1_1/{self.cloud}/image/{action}", data=body, method="POST",
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        )
        try:
            with urllib.request.urlopen(request, timeout=self.TIMEOUT_SECONDS) as response:  # noqa: S310
                return json.loads(response.read())
        except urllib.error.HTTPError as exc:
            # Cloudinary explains itself in a header (wrong key, plan limit...). Never logs the secret.
            logger.error("Cloudinary %s failed: HTTP %s %s", action, exc.code, exc.headers.get("X-Cld-Error", ""))
            raise StorageError("Photo storage refused the request") from None
        except (OSError, ValueError) as exc:
            logger.error("Cloudinary %s failed: %s", action, exc)
            raise StorageError("Couldn't reach photo storage") from None

    def save(self, data: bytes, *, extension: str, folder: str = "") -> StoredFile:
        ext = extension.lower().lstrip(".")
        if not ext.isalnum() or len(ext) > 5:
            raise ValueError("Invalid file extension")
        safe_folder = "/".join(p for p in folder.split("/") if p.isalnum())
        key = "/".join(p for p in ("carvypaar", safe_folder, uuid.uuid4().hex) if p)
        params = self._sign({"public_id": key, "timestamp": str(int(time.time()))})
        result = self._post("upload", params, (f"photo.{ext}", data))
        url = result.get("secure_url")
        if not isinstance(url, str) or not url.startswith("https://"):
            raise StorageError("Photo storage gave an unexpected answer")
        return StoredFile(key=key, url=url)

    def delete(self, key: str) -> None:
        if not key.startswith("carvypaar/"):  # saved on local disk before the switch to Cloudinary
            return
        self._post("destroy", self._sign({"invalidate": "true", "public_id": key, "timestamp": str(int(time.time()))}))

    def url_for(self, key: str) -> str:
        return f"https://res.cloudinary.com/{self.cloud}/image/upload/{key}"


@lru_cache
def get_storage() -> StorageBackend:
    if settings.storage_backend == "cloudinary":
        if not settings.CLOUDINARY_URL:
            raise RuntimeError("STORAGE_BACKEND is cloudinary but CLOUDINARY_URL isn't set")
        return CloudinaryStorage(settings.CLOUDINARY_URL)
    return LocalStorage(settings.UPLOAD_DIR, settings.PUBLIC_BASE_URL)
