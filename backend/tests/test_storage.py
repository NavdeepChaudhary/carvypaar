"""Cloudinary photo storage, against a local stand-in for its API."""
import hashlib
import io
import json
import re
import urllib.error

import pytest

from app.core.config import Settings, settings
from app.services import storage
from app.services.storage import CloudinaryStorage, StorageError
from tests.conftest import auth_header
from tests.test_listings import CAR, png_bytes

URL = "cloudinary://123456:s3cr%2Fet@MyCloud"


@pytest.fixture()
def cloud(monkeypatch):
    calls = []

    def fake_urlopen(request, timeout):
        fields = dict(re.findall(rb'name="(\w+)"\r\n\r\n([^\r]*)\r\n', request.data))
        calls.append((request.full_url, {k.decode(): v.decode() for k, v in fields.items()}, request.data))
        key = calls[-1][1]["public_id"]
        return io.BytesIO(json.dumps({"secure_url": f"https://res.cloudinary.com/MyCloud/image/upload/v1/{key}.webp"}).encode())

    monkeypatch.setattr(storage.urllib.request, "urlopen", fake_urlopen)
    return calls


def test_upload_and_delete_are_signed(cloud):
    store = CloudinaryStorage(URL)
    saved = store.save(b"photo-bytes", extension="webp", folder="listings/7")
    address, fields, body = cloud[0]
    assert address == "https://api.cloudinary.com/v1_1/MyCloud/image/upload"
    assert saved.key.startswith("carvypaar/listings/7/") and saved.key in saved.url and b"photo-bytes" in body
    expected = hashlib.sha1(f"public_id={saved.key}&timestamp={fields['timestamp']}s3cr/et".encode()).hexdigest()
    assert fields["signature"] == expected and fields["api_key"] == "123456" and b"s3cr/et" not in body

    store.delete(saved.key)
    assert cloud[1][0].endswith("/image/destroy") and cloud[1][1]["public_id"] == saved.key
    store.delete("listings/7/old-local-file.webp")  # from before the switch: nothing to call
    assert len(cloud) == 2


@pytest.mark.parametrize("bad", ["", "https://x", "cloudinary://key@cloud", "cloudinary://key:secret@"])
def test_bad_address_is_refused(bad):
    with pytest.raises(ValueError):
        CloudinaryStorage(bad)


def test_backend_is_picked_from_the_environment():
    assert Settings(_env_file=None, CLOUDINARY_URL=None).storage_backend == "local"
    assert Settings(_env_file=None, CLOUDINARY_URL=URL).storage_backend == "cloudinary"


def test_storage_outage_gives_a_clear_error_and_saves_nothing(client, register_user, monkeypatch):
    def down(request, timeout):
        raise urllib.error.URLError("no route")

    monkeypatch.setattr(storage.urllib.request, "urlopen", down)
    monkeypatch.setattr("app.services.listing_service.get_storage", lambda: CloudinaryStorage(URL))
    seller = auth_header(register_user("seller@example.com", role="seller")["access_token"])
    listing_id = client.post("/api/listings", json=CAR, headers=seller).json()["id"]
    res = client.post(f"/api/listings/{listing_id}/images", files=[("files", ("a.png", png_bytes(), "image/png"))], headers=seller)
    assert res.status_code == 503 and "Photos" in res.json()["detail"]
    assert client.get(f"/api/listings/{listing_id}", headers=seller).json()["images"] == []
