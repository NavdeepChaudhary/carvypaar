"""Dealer accounts: applying, admin review, showroom, team access, offers and CSV upload."""
import pytest

from app.core.config import settings
from tests.test_admin import admin, h  # noqa: F401  (fixture)
from tests.test_listings import CAR, create_car

SHOP = {
    "name": "Sharma Motors",
    "phone": "+91 98765 43210",
    "email": "sales@sharmamotors.in",
    "address": "12 Ring Road, Lajpat Nagar",
    "city": "Delhi",
    "gst_number": "07abcde1234f1z5",
    "website": "sharmamotors.in",
    "description": "Certified pre-owned cars since 1998.",
}


def apply(client, person, **overrides):
    res = client.post("/api/dealers/apply", json={**SHOP, **overrides}, headers=h(person))
    assert res.status_code == 201, res.text
    return res.json()


@pytest.fixture()
def owner(register_user):
    return register_user("owner@example.com", role="buyer", full_name="Ravi Sharma")


@pytest.fixture()
def dealer(client, owner, admin):  # noqa: F811
    """An approved dealership owned by `owner`."""
    d = apply(client, owner)
    res = client.post(f"/api/admin/dealers/{d['id']}/approve", headers=h(admin))
    assert res.status_code == 200, res.text
    return res.json()


def join(client, owner, person, email):
    inv = client.post("/api/dealers/me/invites", json={"email": email}, headers=h(owner))
    assert inv.status_code == 201, inv.text
    res = client.post(f"/api/dealers/invites/{inv.json()['id']}/accept", headers=h(person))
    assert res.status_code == 200, res.text


# ---------------------------------------------------------------- applying and review
def test_apply_is_pending_and_private_until_approved(client, owner, admin):  # noqa: F811
    d = apply(client, owner)
    assert d["status"] == "pending"
    assert d["slug"] == "sharma-motors"
    assert d["gst_number"] == "07ABCDE1234F1Z5"
    assert d["website"] == "https://sharmamotors.in"

    me = client.get("/api/dealers/me", headers=h(owner)).json()
    assert me["role"] == "owner" and me["dealership"]["id"] == d["id"]
    assert client.get("/api/dealers/sharma-motors").status_code == 404
    assert client.get("/api/dealers").json()["total"] == 0
    # Admins were told about the application.
    notes = client.get("/api/notifications", headers=h(admin)).json()
    assert any("Sharma Motors" in n["title"] for n in notes["items"])

    # Not approved yet: no dashboard, no team.
    assert client.get("/api/dealers/me/dashboard", headers=h(owner)).status_code == 409
    assert client.post("/api/dealers/me/invites", json={"email": "x@example.com"}, headers=h(owner)).status_code == 409

    assert client.post(f"/api/admin/dealers/{d['id']}/approve", headers=h(admin)).json()["status"] == "approved"
    assert client.get("/api/dealers/sharma-motors").status_code == 200
    assert client.get("/api/users/me", headers=h(owner)).json()["role"] == "seller"  # can list cars now


def test_one_dealership_per_user_and_validation(client, owner):
    apply(client, owner)
    assert client.post("/api/dealers/apply", json=SHOP, headers=h(owner)).status_code == 409
    bad = client.post("/api/dealers/apply", json={**SHOP, "gst_number": "123"}, headers=h(owner))
    assert bad.status_code == 422


def test_reserved_and_duplicate_slugs(client, register_user):
    a = register_user("a@example.com")
    b = register_user("b@example.com")
    c = register_user("c@example.com")
    assert apply(client, a, name="Me")["slug"] == "me-2"
    assert apply(client, b, name="Sharma Motors")["slug"] == "sharma-motors"
    assert apply(client, c, name="Sharma  Motors!")["slug"] == "sharma-motors-2"


def test_reject_then_edit_resubmits(client, owner, admin):  # noqa: F811
    d = apply(client, owner)
    res = client.post(f"/api/admin/dealers/{d['id']}/reject", json={"reason": "GSTIN doesn't match"}, headers=h(admin))
    assert res.json()["status"] == "rejected"
    me = client.get("/api/dealers/me", headers=h(owner)).json()["dealership"]
    assert me["rejection_reason"] == "GSTIN doesn't match"

    upd = client.patch("/api/dealers/me", json={"gst_number": "07ABCDE1234F2Z4"}, headers=h(owner)).json()
    assert upd["status"] == "pending" and upd["rejection_reason"] is None


def test_admin_dealer_routes_require_admin(client, owner):
    d = apply(client, owner)
    assert client.get("/api/admin/dealers", headers=h(owner)).status_code == 403
    assert client.post(f"/api/admin/dealers/{d['id']}/approve", headers=h(owner)).status_code == 403


# ---------------------------------------------------------------- showroom and cars
def test_dealer_cars_are_tagged_and_filterable(client, owner, dealer, register_user):
    private = register_user("private@example.com", role="seller")
    car = create_car(client, owner["access_token"])
    create_car(client, private["access_token"], title="Private seller hatchback")

    assert car["dealership"]["slug"] == "sharma-motors"
    page = client.get("/api/listings", params={"dealership_id": dealer["id"]}).json()
    assert [c["id"] for c in page["items"]] == [car["id"]]
    assert client.get("/api/listings", params={"dealer_only": True}).json()["total"] == 1
    assert client.get("/api/listings").json()["total"] == 2

    showroom = client.get("/api/dealers/sharma-motors").json()
    assert showroom["active_cars"] == 1
    assert "gst_number" not in showroom  # private to the team and admins
    assert client.get("/api/dealers", params={"city": "del"}).json()["items"][0]["name"] == "Sharma Motors"


def test_claim_existing_private_listings(client, owner, admin):  # noqa: F811
    # Listed as a private seller before applying.
    client.post("/api/users/me/become-seller", headers=h(owner))
    create_car(client, owner["access_token"])
    d = apply(client, owner)
    client.post(f"/api/admin/dealers/{d['id']}/approve", headers=h(admin))

    assert client.get("/api/dealers/me/private-listings", headers=h(owner)).json() == {"count": 1}
    assert client.post("/api/dealers/me/claim-listings", headers=h(owner)).json() == {"moved": 1}
    assert len(client.get("/api/dealers/me/listings", headers=h(owner)).json()) == 1


def test_verified_dealers_skip_approval_by_default(client, owner, dealer, register_user, monkeypatch):
    monkeypatch.setattr(settings, "REQUIRE_LISTING_APPROVAL", True)
    private = register_user("private@example.com", role="seller")
    assert create_car(client, owner["access_token"])["status"] == "active"
    assert create_car(client, private["access_token"])["status"] == "pending"
    monkeypatch.setattr(settings, "VERIFIED_DEALERS_SKIP_APPROVAL", False)
    assert create_car(client, owner["access_token"])["status"] == "pending"


# ---------------------------------------------------------------- team
def test_team_members_manage_every_dealer_car(client, owner, dealer, register_user):
    staff = register_user("staff@example.com", role="buyer", full_name="Anil Staff")
    outsider = register_user("outsider@example.com", role="seller")
    owners_car = create_car(client, owner["access_token"])

    # Invites show up for the invited person only.
    inv = client.post("/api/dealers/me/invites", json={"email": "Staff@Example.com"}, headers=h(owner)).json()
    assert client.get("/api/dealers/me", headers=h(outsider)).json()["invites"] == []
    mine = client.get("/api/dealers/me", headers=h(staff)).json()["invites"]
    assert mine[0]["dealership"]["name"] == "Sharma Motors" and mine[0]["invited_by"] == "Ravi Sharma"
    assert client.post(f"/api/dealers/invites/{inv['id']}/accept", headers=h(outsider)).status_code == 404
    assert client.post(f"/api/dealers/invites/{inv['id']}/accept", headers=h(staff)).status_code == 200
    assert client.get("/api/users/me", headers=h(staff)).json()["role"] == "seller"

    # Staff edit the owner's car; a stranger can't.
    res = client.patch(f"/api/listings/{owners_car['id']}", json={"price": 5500000}, headers=h(staff))
    assert res.status_code == 200 and res.json()["is_owner"] is True
    assert client.patch(f"/api/listings/{owners_car['id']}", json={"price": 1}, headers=h(outsider)).status_code == 403

    # Staff's cars join the showroom too, and the whole team sees them.
    staff_car = create_car(client, staff["access_token"], title="Staff listed SUV")
    assert staff_car["dealership"]["id"] == dealer["id"]
    rows = client.get("/api/dealers/me/listings", headers=h(owner)).json()
    assert {r["listed_by"] for r in rows} == {"Ravi Sharma", "Anil Staff"}

    team = client.get("/api/dealers/me/team", headers=h(owner)).json()
    assert [(m["full_name"], m["role"]) for m in team["members"]] == [("Ravi Sharma", "owner"), ("Anil Staff", "staff")]
    # Staff can't manage the team or the business details.
    assert client.post("/api/dealers/me/invites", json={"email": "z@example.com"}, headers=h(staff)).status_code == 403
    assert client.patch("/api/dealers/me", json={"name": "Hijacked"}, headers=h(staff)).status_code == 403
    assert client.delete(f"/api/dealers/me/members/{owner['user']['id']}", headers=h(owner)).status_code == 409

    # Removing staff keeps their cars in the showroom, under the owner.
    assert client.delete(f"/api/dealers/me/members/{staff['user']['id']}", headers=h(owner)).status_code == 204
    assert client.patch(f"/api/listings/{owners_car['id']}", json={"price": 1000}, headers=h(staff)).status_code == 403
    rows = client.get("/api/dealers/me/listings", headers=h(owner)).json()
    assert {r["listed_by"] for r in rows} == {"Ravi Sharma"} and len(rows) == 2


def test_staff_can_leave_but_owner_cannot(client, owner, dealer, register_user):
    staff = register_user("staff@example.com")
    join(client, owner, staff, "staff@example.com")
    assert client.post("/api/dealers/me/leave", headers=h(owner)).status_code == 409
    assert client.post("/api/dealers/me/leave", headers=h(staff)).status_code == 204
    assert client.get("/api/dealers/me", headers=h(staff)).json()["dealership"] is None


def test_offers_reach_the_whole_team(client, owner, dealer, register_user):
    staff = register_user("staff@example.com")
    buyer = register_user("buyer@example.com")
    join(client, owner, staff, "staff@example.com")
    car = create_car(client, owner["access_token"])

    assert client.post(f"/api/listings/{car['id']}/offers", json={"amount": 5000000}, headers=h(staff)).status_code == 403
    offer = client.post(f"/api/listings/{car['id']}/offers", json={"amount": 5000000}, headers=h(buyer)).json()
    received = client.get("/api/offers", params={"box": "received"}, headers=h(staff)).json()
    assert [o["id"] for o in received] == [offer["id"]]
    res = client.patch(f"/api/offers/{offer['id']}", json={"status": "accepted"}, headers=h(staff))
    assert res.status_code == 200, res.text

    dash = client.get("/api/dealers/me/dashboard", headers=h(owner)).json()
    assert dash["cars_total"] == 1 and dash["team_size"] == 2


def test_suspension_hides_showroom_and_shared_access(client, owner, dealer, admin, register_user):  # noqa: F811
    staff = register_user("staff@example.com")
    join(client, owner, staff, "staff@example.com")
    car = create_car(client, owner["access_token"])

    res = client.post(f"/api/admin/dealers/{dealer['id']}/suspend", json={"reason": "Fake stock"}, headers=h(admin))
    assert res.json()["status"] == "suspended"
    assert client.get("/api/dealers/sharma-motors").status_code == 404
    assert client.get(f"/api/listings/{car['id']}").json()["dealership"] is None  # no badge
    assert client.patch(f"/api/listings/{car['id']}", json={"price": 1000}, headers=h(staff)).status_code == 403
    assert client.patch(f"/api/listings/{car['id']}", json={"price": 1000}, headers=h(owner)).status_code == 200

    client.post(f"/api/admin/dealers/{dealer['id']}/approve", headers=h(admin))  # reinstate
    assert client.get("/api/dealers/sharma-motors").status_code == 200


# ---------------------------------------------------------------- CSV bulk upload
CSV_GOOD = (
    "Make,Model,Year,Kms Driven,Fuel,Transmission,Body Type,Condition,Colour,Price,Features\n"
    'Hyundai,Creta,2021,"32,000",Diesel,Auto,SUV,Excellent,White,"₹14,50,000",Sunroof;Cruise control\n'
    "Maruti Suzuki,Swift,2019,41000,petrol,manual,hatchback,good,Red,560000,\n"
    "\n"
    "Tata,Nexon,2035,1000,electric,automatic,suv,new,Blue,1500000,\n"
    "Honda,City,2020,abc,petrol,cvt,sedan,good,Grey,900000,\n"
)


def upload(client, person, text, dry_run=False):
    return client.post(
        "/api/dealers/me/import",
        params={"dry_run": dry_run},
        files={"file": ("cars.csv", text.encode("utf-8"), "text/csv")},
        headers=h(person),
    )


def test_csv_import_creates_valid_rows_and_reports_the_rest(client, owner, dealer):
    check = upload(client, owner, CSV_GOOD, dry_run=True).json()
    assert check["created"] == 2 and check["created_ids"] == []
    assert [e["row"] for e in check["errors"]] == [5, 6]
    assert "year" in check["errors"][0]["message"].lower()
    assert client.get("/api/dealers/me/listings", headers=h(owner)).json() == []  # dry run saved nothing

    res = upload(client, owner, CSV_GOOD).json()
    assert res["created"] == 2 and len(res["created_ids"]) == 2
    creta = client.get(f"/api/listings/{res['created_ids'][0]}").json()
    assert creta["title"] == "2021 Hyundai Creta"
    assert creta["mileage"] == 32000 and creta["price"] == 1450000
    assert creta["transmission"] == "automatic" and creta["location"] == "Delhi"
    assert creta["features"] == ["Sunroof", "Cruise control"]
    assert creta["dealership"]["id"] == dealer["id"]


def test_csv_import_rejects_bad_files(client, owner, dealer, register_user):
    assert upload(client, owner, "make,model\nBMW,X1\n").status_code == 422  # missing columns
    assert upload(client, owner, "").status_code == 422
    loner = register_user("loner@example.com", role="seller")
    assert upload(client, loner, CSV_GOOD).status_code == 404  # not a dealer


def test_csv_import_row_cap(client, owner, dealer, monkeypatch):
    monkeypatch.setattr(settings, "DEALER_IMPORT_MAX_ROWS", 2)
    header, *rows = CSV_GOOD.strip().split("\n")
    body = "\n".join([header, rows[1], rows[1], rows[1]])
    assert upload(client, owner, body).status_code == 422


def test_admin_dealer_list(client, owner, dealer, admin):  # noqa: F811
    create_car(client, owner["access_token"])
    rows = client.get("/api/admin/dealers", params={"status": "approved"}, headers=h(admin)).json()["items"]
    assert rows[0]["owner_email"] == "owner@example.com" and rows[0]["cars"] == 1 and rows[0]["members"] == 1
    assert client.get("/api/admin/dealers", params={"status": "pending"}, headers=h(admin)).json()["total"] == 0


def test_car_fixture_shape_unchanged():
    assert "dealership" not in CAR  # dealers are inferred from the seller, never sent by the client


def test_logo_upload_replaces_the_old_file(client, owner, dealer):
    from tests.test_listings import png_bytes

    def send(color):
        return client.post("/api/dealers/me/logo", files={"file": ("logo.png", png_bytes(color=color), "image/png")},
                           headers=h(owner))

    first = send((10, 10, 10))
    assert first.status_code == 200, first.text
    second = send((200, 10, 10)).json()
    assert second["logo_url"] and second["logo_url"] != first.json()["logo_url"]
    assert client.get("/api/dealers/sharma-motors").json()["logo_url"] == second["logo_url"]
    bad = client.post("/api/dealers/me/logo", files={"file": ("x.txt", b"hello", "text/plain")}, headers=h(owner))
    assert bad.status_code == 422


def test_invites_can_be_cancelled_or_declined(client, owner, dealer, register_user):
    guest = register_user("guest@example.com")
    first = client.post("/api/dealers/me/invites", json={"email": "guest@example.com"}, headers=h(owner)).json()
    assert client.post("/api/dealers/me/invites", json={"email": "guest@example.com"}, headers=h(owner)).status_code == 409
    assert client.get("/api/dealers/me/team", headers=h(owner)).json()["invites"][0]["email"] == "guest@example.com"
    assert client.delete(f"/api/dealers/me/invites/{first['id']}", headers=h(owner)).status_code == 204
    assert client.get("/api/dealers/me", headers=h(guest)).json()["invites"] == []

    second = client.post("/api/dealers/me/invites", json={"email": "guest@example.com"}, headers=h(owner)).json()
    assert client.post(f"/api/dealers/invites/{second['id']}/decline", headers=h(guest)).status_code == 204
    assert client.get("/api/dealers/me/team", headers=h(owner)).json()["invites"] == []
    # Someone who already runs a dealership can't be invited elsewhere.
    assert client.post("/api/dealers/me/invites", json={"email": "owner@example.com"}, headers=h(owner)).status_code == 409
