"""Loyalty points: welcome bonus, holds on offers, redemption on won auctions, admin sales."""
from datetime import timedelta

from app.core.security import utcnow
from app.models import Auction, Listing, ListingStatus
from app.services import auction_service
from tests.conftest import auth_header
from tests.test_auctions import bid, h, set_times, start_auction
from tests.test_listings import create_car


def wallet(client, person):
    res = client.get("/api/users/me/wallet", headers=h(person))
    assert res.status_code == 200, res.text
    return res.json()


def offer(client, person, car, amount, points=0):
    return client.post(f"/api/listings/{car['id']}/offers", json={"amount": amount, "points": points}, headers=h(person))


def test_welcome_bonus_once_with_notification(client, register_user):
    buyer = register_user("new@example.com", keep_welcome_notification=True)
    w = wallet(client, buyer)
    assert w["balance"] == 50_000 and w["rupee_value"] == 5000.0
    assert w["step_points"] == 1_000 and w["step_rupees"] == 100
    assert [(e["kind"], e["points"]) for e in w["entries"]] == [("welcome", 50_000)]

    # Signing in again or reopening the wallet never grants it twice.
    from tests.conftest import clerk_token

    assert client.post("/api/auth/clerk", json={"token": clerk_token("new@example.com")}).status_code == 200
    assert wallet(client, buyer)["balance"] == 50_000

    notes = client.get("/api/notifications", headers=h(buyer)).json()["items"]
    welcome = [n for n in notes if n["type"] == "system"]
    assert len(welcome) == 1 and "50,000 welcome points" in welcome[0]["title"]


def test_wallet_requires_sign_in(client):
    assert client.get("/api/users/me/wallet").status_code == 401


def test_offer_holds_points_and_returns_them(client, register_user):
    seller = register_user("seller@example.com", role="seller")
    buyer = register_user("buyer@example.com")
    car = create_car(client, seller["access_token"])

    res = offer(client, buyer, car, 5_000_000, points=3_000)
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["points_used"] == 3_000 and body["points_discount"] == 300.0
    assert wallet(client, buyer)["balance"] == 47_000  # held

    # The seller is told CarVypaar covers the points part.
    note = client.get("/api/notifications", headers=h(seller)).json()["items"][0]
    assert note["type"] == "offer_received" and "CarVypaar pays" in note["body"]

    # Replacing the offer releases the old hold and holds the new amount.
    assert offer(client, buyer, car, 5_100_000, points=5_000).status_code == 201
    assert wallet(client, buyer)["balance"] == 45_000
    pending = [o for o in client.get("/api/offers", params={"box": "sent"}, headers=h(buyer)).json() if o["status"] == "pending"][0]

    # Withdrawing returns everything.
    assert client.patch(f"/api/offers/{pending['id']}", json={"status": "withdrawn"}, headers=h(buyer)).status_code == 200
    w = wallet(client, buyer)
    assert w["balance"] == 50_000
    assert [e["kind"] for e in w["entries"]][:2] == ["refund", "hold"]


def test_rejected_offer_returns_points_and_accepted_keeps_them_spent(client, register_user):
    seller = register_user("seller@example.com", role="seller")
    buyer = register_user("buyer@example.com")
    car1 = create_car(client, seller["access_token"])
    car2 = create_car(client, seller["access_token"])

    o1 = offer(client, buyer, car1, 5_000_000, points=2_000).json()
    o2 = offer(client, buyer, car2, 5_000_000, points=4_000).json()
    assert wallet(client, buyer)["balance"] == 44_000

    assert client.patch(f"/api/offers/{o1['id']}", json={"status": "rejected"}, headers=h(seller)).status_code == 200
    assert wallet(client, buyer)["balance"] == 46_000
    assert client.patch(f"/api/offers/{o2['id']}", json={"status": "accepted"}, headers=h(seller)).status_code == 200
    assert wallet(client, buyer)["balance"] == 46_000  # spent on the car


def test_points_rules(client, register_user):
    seller = register_user("seller@example.com", role="seller")
    buyer = register_user("buyer@example.com")
    car = create_car(client, seller["access_token"])

    res = offer(client, buyer, car, 5_000_000, points=1_500)  # not a whole step
    assert res.status_code == 400 and "steps of 1,000" in res.json()["detail"]
    res = offer(client, buyer, car, 5_000_000, points=51_000)  # more than the balance
    assert res.status_code == 400 and "only have 50,000" in res.json()["detail"]
    res = offer(client, buyer, car, 900, points=10_000)  # Rs 1,000 can't cover the whole price
    assert res.status_code == 400 and "whole price" in res.json()["detail"]
    assert offer(client, buyer, car, 5_000_000, points=-1_000).status_code == 422
    assert wallet(client, buyer)["balance"] == 50_000  # nothing held by failed attempts

    # Two pending offers can't spend the same points twice.
    car2 = create_car(client, seller["access_token"])
    assert offer(client, buyer, car, 5_000_000, points=30_000).status_code == 201
    assert offer(client, buyer, car2, 5_000_000, points=30_000).status_code == 400


def test_moving_to_auction_returns_held_points(client, register_user):
    seller = register_user("seller@example.com", role="seller")
    buyer = register_user("buyer@example.com")
    car = create_car(client, seller["access_token"])
    assert offer(client, buyer, car, 5_000_000, points=6_000).status_code == 201
    end = (utcnow() + timedelta(hours=1)).isoformat()
    res = client.post(f"/api/listings/{car['id']}/auction", json={"starting_price": 4_000_000, "bid_increment": 10_000,
                      "end_time": end}, headers=h(seller))
    assert res.status_code == 201, res.text
    assert wallet(client, buyer)["balance"] == 50_000


def test_deleting_listing_returns_held_points(client, register_user):
    seller = register_user("seller@example.com", role="seller")
    buyer = register_user("buyer@example.com")
    car = create_car(client, seller["access_token"])
    assert offer(client, buyer, car, 5_000_000, points=4_000).status_code == 201
    assert client.delete(f"/api/listings/{car['id']}", headers=h(seller)).status_code == 204
    assert wallet(client, buyer)["balance"] == 50_000


def test_winner_uses_points_once(client, register_user, db_session):
    seller = register_user("seller@example.com", role="seller")
    alice = register_user("alice@example.com")
    bob = register_user("bob@example.com")
    detail = start_auction(client, seller)
    auction_id = detail["auction"]["id"]

    # Not before the auction is won.
    assert client.post(f"/api/auctions/{auction_id}/points", json={"points": 1_000}, headers=h(bob)).status_code == 403

    bid(client, alice, auction_id, 1_000_000)
    bid(client, bob, auction_id, 1_010_000)
    set_times(db_session, auction_id, end_in_seconds=-1)
    assert auction_service.tick(db_session)["closed"] == 1

    # Only the winner, only whole steps, only once.
    assert client.post(f"/api/auctions/{auction_id}/points", json={"points": 1_000}, headers=h(alice)).status_code == 403
    assert client.post(f"/api/auctions/{auction_id}/points", json={"points": 2_500}, headers=h(bob)).status_code == 400
    res = client.post(f"/api/auctions/{auction_id}/points", json={"points": 50_000}, headers=h(bob))
    assert res.status_code == 200, res.text
    assert res.json()["winner_points_used"] == 50_000
    assert client.post(f"/api/auctions/{auction_id}/points", json={"points": 1_000}, headers=h(bob)).status_code == 409
    assert wallet(client, bob)["balance"] == 0
    assert client.get(f"/api/auctions/{auction_id}").json()["auction"]["winner_points_used"] == 50_000

    note = client.get("/api/notifications", headers=h(seller)).json()["items"][0]
    assert "CarVypaar pays ₹5,000" in note["body"] and "full ₹10,10,000" not in note["body"]


def test_points_claim_window(client, register_user, db_session):
    seller = register_user("seller@example.com", role="seller")
    bob = register_user("bob@example.com")
    auction_id = start_auction(client, seller)["auction"]["id"]
    bid(client, bob, auction_id, 1_000_000)
    set_times(db_session, auction_id, end_in_seconds=-1)
    auction_service.tick(db_session)
    a = db_session.get(Auction, auction_id)
    a.end_time = utcnow() - timedelta(days=8)
    a.start_time = a.end_time - timedelta(hours=1)
    a.original_end_time = a.end_time
    db_session.commit()
    res = client.post(f"/api/auctions/{auction_id}/points", json={"points": 1_000}, headers=h(bob))
    assert res.status_code == 409 and "within 7 days" in res.json()["detail"]


def test_admin_sales_show_points_discount(client, register_user, db_session):
    admin = register_user("admin@example.com", role="admin")
    seller = register_user("seller@example.com", role="seller")
    buyer = register_user("buyer@example.com")
    car = create_car(client, seller["access_token"])
    o = offer(client, buyer, car, 5_000_000, points=10_000).json()
    assert client.patch(f"/api/offers/{o['id']}", json={"status": "accepted"}, headers=h(seller)).status_code == 200
    listing = db_session.get(Listing, car["id"])
    listing.status = ListingStatus.SOLD
    db_session.commit()

    sales = client.get("/api/admin/sales", headers=auth_header(admin["access_token"])).json()
    row = sales["items"][0]
    assert row["sold_price"] == 5_000_000.0 and row["seller_amount"] == 4_900_000.0  # seller still gets full price less commission
    assert row["points_used"] == 10_000 and row["points_discount"] == 1000.0
    assert sales["commission"] == 100_000.0 and sales["points_discount"] == 1000.0 and sales["net_commission"] == 99_000.0


def test_points_capped_at_half_the_commission_per_car(client, register_user):
    """On a Rs 3.3 L car, CarVypaar's 2% fee is Rs 6,600, so points can cover at most Rs 3,300."""
    seller = register_user("seller@example.com", role="seller")
    buyer = register_user("buyer@example.com")
    alto = create_car(client, seller["access_token"], price=330_000)

    res = offer(client, buyer, alto, 330_000, points=40_000)
    assert res.status_code == 400
    assert "up to 33,000 points (₹3,300)" in res.json()["detail"]
    ok = offer(client, buyer, alto, 330_000, points=33_000)
    assert ok.status_code == 201, ok.text
    assert ok.json()["points_discount"] == 3300.0
    assert wallet(client, buyer)["balance"] == 17_000  # the rest stays for the next car

    w = wallet(client, buyer)
    assert w["commission_pct"] == 2.0 and w["max_commission_share"] == 0.5


def test_full_bonus_fits_a_five_lakh_car(client, register_user):
    seller = register_user("seller@example.com", role="seller")
    buyer = register_user("buyer@example.com")
    car = create_car(client, seller["access_token"], price=500_000)
    res = offer(client, buyer, car, 500_000, points=50_000)
    assert res.status_code == 201, res.text
    assert res.json()["points_discount"] == 5000.0 and wallet(client, buyer)["balance"] == 0
