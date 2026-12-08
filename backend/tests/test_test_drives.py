"""Test drive bookings: booking rules, seller and dealer-team replies, cancelling, notifications."""
from datetime import timedelta

from app.core.security import utcnow
from tests.test_admin import admin, h  # noqa: F401  (fixture)
from tests.test_dealers import dealer, join, owner  # noqa: F401  (fixtures)
from tests.test_listings import create_car


def when(hours=48):
    return (utcnow() + timedelta(hours=hours)).isoformat()


def book(client, person, car_id, **overrides):
    body = {"scheduled_at": when(), "phone": "+91 98111 22233", "note": "Weekend works best", **overrides}
    return client.post(f"/api/listings/{car_id}/test-drives", json=body, headers=h(person))


def test_book_confirm_and_notify(client, register_user):
    seller = register_user("seller@example.com", role="seller")
    buyer = register_user("buyer@example.com", full_name="Meera Buyer")
    car = create_car(client, seller["access_token"])

    res = book(client, buyer, car["id"])
    assert res.status_code == 201, res.text
    td = res.json()
    assert td["status"] == "requested" and td["is_seller"] is False and td["dealership"] is None

    notes = client.get("/api/notifications", headers=h(seller)).json()["items"]
    assert notes[0]["type"] == "test_drive" and "Meera Buyer" in notes[0]["body"]

    received = client.get("/api/test-drives", params={"box": "received"}, headers=h(seller)).json()
    assert [r["id"] for r in received] == [td["id"]] and received[0]["is_seller"] is True
    assert client.get("/api/test-drives", params={"box": "received"}, headers=h(buyer)).json() == []

    # The buyer can't confirm their own request.
    assert client.patch(f"/api/test-drives/{td['id']}", json={"status": "confirmed"}, headers=h(buyer)).status_code == 409
    res = client.patch(f"/api/test-drives/{td['id']}", json={"status": "confirmed", "seller_note": "Ask for Raj"}, headers=h(seller))
    assert res.status_code == 200 and res.json()["status"] == "confirmed"
    buyer_notes = client.get("/api/notifications", headers=h(buyer)).json()["items"]
    assert "confirmed" in buyer_notes[0]["title"] and "Ask for Raj" in buyer_notes[0]["body"]

    sent = client.get("/api/test-drives", params={"box": "sent"}, headers=h(buyer)).json()
    assert sent[0]["seller_note"] == "Ask for Raj"


def test_booking_rules(client, register_user):
    seller = register_user("seller@example.com", role="seller")
    buyer = register_user("buyer@example.com")
    stranger = register_user("stranger@example.com")
    car = create_car(client, seller["access_token"])

    assert book(client, seller, car["id"]).status_code == 403  # own car
    assert book(client, buyer, car["id"], scheduled_at=when(0.2)).status_code == 422  # too soon
    assert book(client, buyer, car["id"], scheduled_at=when(24 * 90)).status_code == 422  # too far
    assert book(client, buyer, car["id"], phone="").status_code == 422
    first = book(client, buyer, car["id"]).json()
    assert book(client, buyer, car["id"]).status_code == 409  # one open booking per car
    assert client.patch(f"/api/test-drives/{first['id']}", json={"status": "cancelled"}, headers=h(stranger)).status_code == 404

    # Cancelling frees the buyer to pick another time; the seller is told.
    assert client.patch(f"/api/test-drives/{first['id']}", json={"status": "cancelled"}, headers=h(buyer)).json()["status"] == "cancelled"
    assert "cancelled" in client.get("/api/notifications", headers=h(seller)).json()["items"][0]["title"]
    assert book(client, buyer, car["id"]).status_code == 201

    # Sold cars can't be booked.
    client.patch(f"/api/listings/{car['id']}", json={"status": "sold"}, headers=h(seller))
    assert book(client, stranger, car["id"]).status_code in (404, 409)


def test_seller_declines_and_cancels(client, register_user):
    seller = register_user("seller@example.com", role="seller")
    buyer = register_user("buyer@example.com")
    car = create_car(client, seller["access_token"])
    td = book(client, buyer, car["id"]).json()
    assert client.patch(f"/api/test-drives/{td['id']}", json={"status": "declined"}, headers=h(seller)).json()["status"] == "declined"
    assert client.patch(f"/api/test-drives/{td['id']}", json={"status": "confirmed"}, headers=h(seller)).status_code == 409

    td2 = book(client, buyer, car["id"]).json()
    client.patch(f"/api/test-drives/{td2['id']}", json={"status": "confirmed"}, headers=h(seller))
    res = client.patch(f"/api/test-drives/{td2['id']}", json={"status": "cancelled", "seller_note": "Car is sold"}, headers=h(seller))
    assert res.json()["status"] == "cancelled"
    assert "cancelled" in client.get("/api/notifications", headers=h(buyer)).json()["items"][0]["title"]


def test_dealer_team_shares_bookings(client, owner, dealer, register_user):  # noqa: F811
    staff = register_user("staff@example.com")
    buyer = register_user("buyer@example.com")
    join(client, owner, staff, "staff@example.com")
    car = create_car(client, owner["access_token"])

    td = book(client, buyer, car["id"]).json()
    assert td["dealership"]["slug"] == "sharma-motors"
    assert td["contact_phone"] == "+91 98765 43210" and td["seller_name"] == "Sharma Motors"
    assert book(client, staff, car["id"]).status_code == 403  # the team can't book its own car

    # Everyone on the team hears about it and can answer it.
    assert client.get("/api/notifications", headers=h(staff)).json()["items"][0]["type"] == "test_drive"
    assert [r["id"] for r in client.get("/api/test-drives", headers=h(staff)).json()] == [td["id"]]
    assert client.patch(f"/api/test-drives/{td['id']}", json={"status": "confirmed"}, headers=h(staff)).status_code == 200
