"""Reading a car from a photo. Only the network call to the vision API is faked."""
import io
import json
import urllib.error

import pytest
from PIL import Image

from app.core.config import settings
from app.services import car_photo
from tests.conftest import auth_header

GOOD = dict(image_type="car", plate="pb 65-AB 1234", make="Maruti Suzuki", model="Swift", color="White",
            body_type="hatchback", fuel_type="unknown", year=0, different_cars=False, variant="", registration_date="",
            valid_until="", owner_number=0, engine_cc=0, seats=0, unclear=[])
RC = GOOD | dict(image_type="rc", variant="VXI", fuel_type="petrol", year=2021, registration_date="2021-03-14", valid_until="2036-03-13",
                 owner_number=1, engine_cc=1197, seats=5, unclear=["color", "owner_name"])


@pytest.fixture()
def vision(monkeypatch):
    state = {"answer": GOOD, "stop": "end_turn", "requests": []}

    def fake_urlopen(req, timeout):
        state["requests"].append(req)
        if isinstance(state["answer"], Exception):
            raise state["answer"]
        content = [{"type": "thinking", "thinking": ""}, {"type": "text", "text": json.dumps(state["answer"])}]
        return io.BytesIO(json.dumps({"stop_reason": state["stop"], "content": content}).encode())

    monkeypatch.setattr(settings, "ANTHROPIC_API_KEY", "sk-test")
    monkeypatch.setattr(car_photo.urllib.request, "urlopen", fake_urlopen)
    return state


def photo() -> dict:
    buf = io.BytesIO()
    Image.new("RGB", (640, 480), "white").save(buf, "JPEG")
    return {"file": ("car.jpg", buf.getvalue(), "image/jpeg")}


@pytest.fixture()
def seller(register_user):
    return auth_header(register_user("seller@example.com", role="seller")["access_token"])


def test_reads_a_car(client, seller, vision):
    res = client.post("/api/car-photo", headers=seller, files=photo())
    assert res.status_code == 200, res.text
    assert res.json() == dict(image_type="car", plate="PB65AB1234", make="Maruti Suzuki", model="Swift", color="White",
                              body_type="hatchback", fuel_type=None, year=None, variant=None, registration_date=None, owner_number=None,
                              engine_cc=None, seats=None, valid_until=None, unclear=[])
    req = vision["requests"][0]
    body = json.loads(req.data)
    assert body["model"] == settings.CAR_PHOTO_MODEL
    assert body["messages"][0]["content"][0]["source"]["media_type"] == "image/webp"
    assert req.get_header("X-api-key") == "sk-test"


def test_drops_values_it_cannot_trust(client, seller, vision):
    vision["answer"] = GOOD | dict(plate="PB65??1234X", year=3021, body_type="spaceship", make="x" * 200, color="unknown")
    body = client.post("/api/car-photo", headers=seller, files=photo()).json()
    assert [body[k] for k in ("plate", "year", "body_type", "make", "color")] == [None] * 5


def test_a_photo_of_something_else_fills_nothing(client, seller, vision):
    vision["answer"] = GOOD | dict(image_type="other")
    body = client.post("/api/car-photo", headers=seller, files=photo()).json()
    assert body["image_type"] == "other" and body["make"] is None


@pytest.mark.parametrize("failure", [
    urllib.error.URLError("down"), urllib.error.HTTPError(car_photo.API_URL, 401, "bad key sk-test", {}, None),
])
def test_api_failure_is_a_clear_message(client, seller, vision, failure):
    vision["answer"] = failure
    res = client.post("/api/car-photo", headers=seller, files=photo())
    assert res.status_code == 500
    assert "yourself" in res.json()["detail"] and "sk-test" not in res.text


def test_refused_or_cut_off_answers_are_not_used(client, seller, vision):
    vision["stop"] = "max_tokens"
    assert client.post("/api/car-photo", headers=seller, files=photo()).status_code == 500


def test_who_can_use_it(client, register_user, vision):
    buyer = auth_header(register_user("buyer@example.com", role="buyer")["access_token"])
    assert client.post("/api/car-photo", files=photo()).status_code == 401
    assert client.post("/api/car-photo", headers=buyer, files=photo()).status_code == 403
    assert vision["requests"] == []


def test_off_without_a_key(client, seller, monkeypatch):
    monkeypatch.setattr(settings, "ANTHROPIC_API_KEY", None)
    assert client.get("/api/car-photo").json() == {"enabled": False}
    assert client.post("/api/car-photo", headers=seller, files=photo()).status_code == 404


def test_only_real_images_are_sent(client, seller, vision):
    res = client.post("/api/car-photo", headers=seller, files={"file": ("a.jpg", b"not an image", "image/jpeg")})
    assert res.status_code == 422 and vision["requests"] == []


def test_accepts_photos_larger_than_the_json_limit(client, seller, vision):
    buf = io.BytesIO()
    Image.effect_noise((1400, 1000), 90).convert("RGB").save(buf, "JPEG", quality=95)
    assert len(buf.getvalue()) > settings.MAX_JSON_BODY_KB * 1024
    assert client.post("/api/car-photo", headers=seller, files={"file": ("a.jpg", buf.getvalue(), "image/jpeg")}).status_code == 200


def both_sides() -> dict:
    return {"file": photo()["file"], "back": photo()["file"]}


def test_reads_both_sides_of_an_rc(client, seller, vision):
    vision["answer"] = RC
    body = client.post("/api/car-photo", headers=seller, files=both_sides()).json()
    assert (body["variant"], body["registration_date"], body["owner_number"], body["engine_cc"], body["seats"], body["valid_until"]) == (
        "VXI", "2021-03-14", 1, 1197, 5, "2036-03-13")
    assert body["unclear"] == ["color"]
    content = json.loads(vision["requests"][0].data)["messages"][0]["content"]
    assert [c["type"] for c in content] == ["image", "image", "text"]


def test_impossible_rc_values_are_dropped(client, seller, vision):
    vision["answer"] = RC | dict(registration_date="2021-02-31", valid_until="soon", owner_number=0, engine_cc=99999, seats=True, unclear="x")
    body = client.post("/api/car-photo", headers=seller, files=both_sides()).json()
    assert [body[k] for k in ("registration_date", "valid_until", "owner_number", "engine_cc", "seats")] == [None] * 5
    assert body["unclear"] == []


def test_sides_of_two_different_rcs_are_refused(client, seller, vision):
    vision["answer"] = RC | dict(different_cars=True)
    res = client.post("/api/car-photo", headers=seller, files=both_sides())
    assert res.status_code == 500 and "same RC" in res.json()["detail"]


def test_a_broken_back_photo_is_refused_before_anything_is_sent(client, seller, vision):
    files = both_sides() | {"back": ("b.jpg", b"not an image", "image/jpeg")}
    assert client.post("/api/car-photo", headers=seller, files=files).status_code == 422 and vision["requests"] == []
