"""Saved-search alerts, similar cars, recently viewed, reports, featuring, certified cars,
slow-moving stock tips and the leads export."""
from datetime import timedelta

from app.core.config import settings
from app.core.security import utcnow
from app.models import Listing
from tests.test_admin import admin, h  # noqa: F401  (fixture)
from tests.test_dealers import dealer, join, owner  # noqa: F401  (fixtures)
from tests.test_listings import create_car
from tests.test_test_drives import book

CHECKLIST = {a: "good" for a in ("engine", "transmission", "brakes", "suspension", "tyres", "body_paint",
                                 "interior", "electricals", "documents")}


def notes(client, person):
    return client.get("/api/notifications", headers=h(person)).json()["items"]


# ---------------------------------------------------------------- saved searches
def test_saved_search_alerts_on_new_matching_cars(client, register_user, admin, monkeypatch):  # noqa: F811
    seller = register_user("seller@example.com", role="seller")
    buyer = register_user("buyer@example.com")
    res = client.post("/api/saved-searches", json={"filters": {"make": "BMW", "max_price": 6000000, "page": 3}}, headers=h(buyer))
    assert res.status_code == 201, res.text
    saved = res.json()
    assert saved["filters"] == {"make": "BMW", "max_price": 6000000} and saved["name"] == "BMW · up to ₹6,000,000"
    assert client.post("/api/saved-searches", json={"filters": {"make": "BMW", "max_price": 6000000}}, headers=h(buyer)).status_code == 409
    assert client.post("/api/saved-searches", json={"filters": {"page": 2}}, headers=h(buyer)).status_code == 422
    assert client.post("/api/saved-searches", json={"filters": {"min_price": 9, "max_price": 1}}, headers=h(buyer)).status_code == 422

    create_car(client, seller["access_token"], make="Audi", title="2021 Audi A4 for sale")  # no match
    assert notes(client, buyer) == []
    car = create_car(client, seller["access_token"])  # BMW at 58 lakh: match
    n = notes(client, buyer)[0]
    assert n["type"] == "saved_search" and n["link"] == f"/cars/{car['id']}" and "BMW" in n["body"]
    assert notes(client, seller) == []  # sellers aren't alerted about their own cars

    # Pending cars alert when an admin approves them.
    monkeypatch.setattr(settings, "REQUIRE_LISTING_APPROVAL", True)
    pending = create_car(client, seller["access_token"], title="Another BMW M340i")
    assert len(notes(client, buyer)) == 1
    client.post(f"/api/admin/listings/{pending['id']}/approve", headers=h(admin))
    assert len(notes(client, buyer)) == 2

    assert [s["id"] for s in client.get("/api/saved-searches", headers=h(buyer)).json()] == [saved["id"]]
    assert client.delete(f"/api/saved-searches/{saved['id']}", headers=h(seller)).status_code == 404
    assert client.delete(f"/api/saved-searches/{saved['id']}", headers=h(buyer)).status_code == 204


def test_csv_import_alerts_once_per_search(client, owner, dealer, register_user):  # noqa: F811
    from tests.test_dealers import CSV_GOOD, upload

    buyer = register_user("buyer@example.com")
    client.post("/api/saved-searches", json={"filters": {"location": "Delhi"}}, headers=h(buyer))
    assert upload(client, owner, CSV_GOOD).json()["created"] == 2
    alerts = [n for n in notes(client, buyer) if n["type"] == "saved_search"]
    assert len(alerts) == 1 and "and 1 more" in alerts[0]["body"] and alerts[0]["link"].startswith("/cars?")


# ---------------------------------------------------------------- similar + recently viewed
def test_similar_cars_and_ids_filter(client, register_user):
    seller = register_user("seller@example.com", role="seller")
    base = create_car(client, seller["access_token"], price=1_000_000, body_type="suv", make="Hyundai", title="Hyundai Creta SX")
    close = create_car(client, seller["access_token"], price=1_100_000, body_type="suv", make="Kia", title="Kia Seltos HTX")
    far = create_car(client, seller["access_token"], price=1_250_000, body_type="sedan", make="Hyundai", title="Hyundai Verna SX")
    create_car(client, seller["access_token"], price=5_000_000, body_type="suv", make="BMW", title="BMW X5 xDrive")  # too pricey
    create_car(client, seller["access_token"], price=1_000_000, body_type="hatchback", make="Tata", title="Tata Altroz XZ")  # unlike

    similar = client.get(f"/api/listings/{base['id']}/similar").json()
    assert [c["id"] for c in similar] == [close["id"], far["id"]]

    page = client.get("/api/listings", params={"ids": f"{far['id']},{base['id']}"}).json()
    assert {c["id"] for c in page["items"]} == {far["id"], base["id"]}
    assert client.get("/api/listings", params={"ids": "1,abc"}).status_code == 422


# ---------------------------------------------------------------- reports
def test_report_listing_and_admin_review(client, register_user, admin):  # noqa: F811
    seller = register_user("seller@example.com", role="seller")
    buyer = register_user("buyer@example.com", full_name="Careful Buyer")
    car = create_car(client, seller["access_token"])

    assert client.post(f"/api/listings/{car['id']}/report", json={"reason": "scam"}, headers=h(seller)).status_code == 403
    res = client.post(f"/api/listings/{car['id']}/report", json={"reason": "scam", "details": "Asked for advance via UPI"}, headers=h(buyer))
    assert res.status_code == 201
    assert client.post(f"/api/listings/{car['id']}/report", json={"reason": "other"}, headers=h(buyer)).status_code == 409
    assert notes(client, admin)[0]["type"] == "listing_report"

    assert client.get("/api/admin/reports", headers=h(buyer)).status_code == 403
    rows = client.get("/api/admin/reports", headers=h(admin)).json()["items"]
    assert rows[0]["reporter_name"] == "Careful Buyer" and rows[0]["open_reports_on_listing"] == 1
    assert client.post(f"/api/admin/reports/{rows[0]['id']}", json={"status": "dismissed", "resolution": "Seller verified"},
                       headers=h(admin)).status_code == 204
    assert client.get("/api/admin/reports", headers=h(admin)).json()["total"] == 0
    assert client.get("/api/admin/reports", params={"status": "dismissed"}, headers=h(admin)).json()["items"][0]["resolution"] == "Seller verified"
    # Once closed, the buyer may report again.
    assert client.post(f"/api/listings/{car['id']}/report", json={"reason": "sold"}, headers=h(buyer)).status_code == 201


# ---------------------------------------------------------------- featured
def test_featuring_dealer_cars(client, owner, dealer, register_user, admin):  # noqa: F811
    private = register_user("private@example.com", role="seller")
    cars = [create_car(client, owner["access_token"], title=f"Dealer car number {i}") for i in range(4)]
    private_car = create_car(client, private["access_token"])

    assert client.post(f"/api/listings/{private_car['id']}/feature", json={"days": 7}, headers=h(private)).status_code == 403
    for c in cars[:3]:
        res = client.post(f"/api/listings/{c['id']}/feature", json={"days": 7}, headers=h(owner))
        assert res.status_code == 200 and res.json()["is_featured"] is True and res.json()["featured_until"]
    assert client.post(f"/api/listings/{cars[3]['id']}/feature", json={"days": 7}, headers=h(owner)).status_code == 409
    # Admins aren't limited; featured cars come first in the default order.
    assert client.post(f"/api/listings/{private_car['id']}/feature", json={"days": 1}, headers=h(admin)).status_code == 200
    items = client.get("/api/listings").json()["items"]
    assert {c["id"] for c in items[:4]} == {c["id"] for c in cars[:3]} | {private_car["id"]}
    assert client.get("/api/listings", params={"featured_only": True}).json()["total"] == 4

    res = client.delete(f"/api/listings/{cars[0]['id']}/feature", headers=h(owner))
    assert res.json()["is_featured"] is False
    assert client.post(f"/api/listings/{cars[3]['id']}/feature", json={"days": 7}, headers=h(owner)).status_code == 200


# ---------------------------------------------------------------- certified
def test_certified_inspection(client, register_user, admin):  # noqa: F811
    seller = register_user("seller@example.com", role="seller")
    car = create_car(client, seller["access_token"])
    url = f"/api/admin/listings/{car['id']}/inspection"
    body = {"score": 88, "checklist": CHECKLIST, "notes": "Clean, original paint"}

    assert client.put(url, json=body, headers=h(seller)).status_code == 403
    assert client.put(url, json={**body, "checklist": {"engine": "good"}}, headers=h(admin)).status_code == 422
    assert client.put(url, json=body, headers=h(admin)).json()["score"] == 88
    assert "Certified" in notes(client, seller)[0]["title"]

    detail = client.get(f"/api/listings/{car['id']}").json()
    assert detail["is_certified"] is True and detail["inspection"]["checklist"]["engine"] == "good"
    assert client.get("/api/listings", params={"certified_only": True}).json()["total"] == 1
    assert client.delete(url, headers=h(admin)).status_code == 204
    assert client.get(f"/api/listings/{car['id']}").json()["is_certified"] is False


# ---------------------------------------------------------------- dealer tools
def test_stale_listings_and_leads_export(client, owner, dealer, register_user, db_session):  # noqa: F811
    buyer = register_user("buyer@example.com", full_name="=HYPERLINK Buyer")
    old = create_car(client, owner["access_token"], title="Old stock Honda City")
    create_car(client, owner["access_token"], title="Fresh stock Honda City")
    db_session.get(Listing, old["id"]).created_at = utcnow() - timedelta(days=45)
    db_session.commit()

    stale = client.get("/api/dealers/me/dashboard", headers=h(owner)).json()["stale_listings"]
    assert [s["listing"]["id"] for s in stale] == [old["id"]]
    assert stale[0]["days_listed"] >= 44 and "photos" in stale[0]["tip"]

    client.post(f"/api/listings/{old['id']}/offers", json={"amount": 5000000, "message": "Cash"}, headers=h(buyer))
    client.post(f"/api/listings/{old['id']}/messages", json={"body": "Still there?"}, headers=h(buyer))
    book(client, buyer, old["id"])
    res = client.get("/api/dealers/me/leads.csv", headers=h(owner))
    assert res.status_code == 200 and res.headers["content-type"].startswith("text/csv")
    text = res.content.decode("utf-8-sig")
    lines = text.strip().splitlines()
    assert lines[0].startswith("Date (UTC),Type,Car,Buyer")
    assert sorted(line.split(",")[1] for line in lines[1:]) == ["Message", "Offer", "Test drive"]
    assert "'=HYPERLINK Buyer" in text  # formula injection neutralised
    loner = register_user("loner@example.com", role="seller")
    assert client.get("/api/dealers/me/leads.csv", headers=h(loner)).status_code == 404
