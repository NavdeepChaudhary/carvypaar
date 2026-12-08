"""Price-drop alerts, the shared dealer inbox, dashboard views per day, and dealer reviews."""
from tests.test_admin import admin, h  # noqa: F401  (fixture)
from tests.test_dealers import dealer, join, owner  # noqa: F401  (fixtures)
from tests.test_listings import create_car
from tests.test_test_drives import book


def notes(client, person):
    return client.get("/api/notifications", headers=h(person)).json()["items"]


# ---------------------------------------------------------------- price drops
def test_price_drop_notifies_people_who_saved_the_car(client, register_user):
    seller = register_user("seller@example.com", role="seller")
    fan = register_user("fan@example.com")
    bystander = register_user("bystander@example.com")
    car = create_car(client, seller["access_token"], price=1_000_000)
    client.post(f"/api/listings/{car['id']}/favorite", headers=h(fan))

    client.patch(f"/api/listings/{car['id']}", json={"price": 1_200_000}, headers=h(seller))  # a rise: silent
    assert notes(client, fan) == []
    client.patch(f"/api/listings/{car['id']}", json={"price": 950_000}, headers=h(seller))
    n = notes(client, fan)[0]
    assert n["type"] == "price_drop" and "₹950,000" in n["body"] and "₹250,000" in n["body"]
    assert n["link"] == f"/cars/{car['id']}"
    assert notes(client, bystander) == []

    client.patch(f"/api/listings/{car['id']}", json={"status": "inactive"}, headers=h(seller))
    client.patch(f"/api/listings/{car['id']}", json={"price": 900_000}, headers=h(seller))  # hidden car: silent
    assert len(notes(client, fan)) == 1


# ---------------------------------------------------------------- shared dealer inbox
def test_dealer_team_shares_one_inbox(client, owner, dealer, register_user):  # noqa: F811
    staff = register_user("staff@example.com", full_name="Anil Staff")
    buyer = register_user("buyer@example.com", full_name="Meera Buyer")
    join(client, owner, staff, "staff@example.com")
    car = create_car(client, owner["access_token"])

    msg = client.post(f"/api/listings/{car['id']}/messages", json={"body": "Is it still available?"}, headers=h(buyer)).json()
    assert msg["customer"]["full_name"] == "Meera Buyer" and msg["via_team"] is False
    # Both the owner (recipient) and staff hear about it.
    assert notes(client, owner)[0]["type"] == "message"
    assert notes(client, staff)[0]["type"] == "message"

    staff_view = client.get("/api/messages", headers=h(staff)).json()
    assert [m["id"] for m in staff_view] == [msg["id"]] and staff_view[0]["via_team"] is True
    # Staff answer the buyer directly, and may mark the team's message read.
    assert client.post(f"/api/messages/{msg['id']}/read", headers=h(staff)).status_code == 204
    reply = client.post(f"/api/messages/{msg['id']}/reply", json={"body": "Yes! Come on Saturday."}, headers=h(staff)).json()
    assert reply["recipient"]["full_name"] == "Meera Buyer" and reply["customer"]["full_name"] == "Meera Buyer"
    assert notes(client, buyer)[0]["title"] == "Anil Staff sent you a message"

    # The buyer's next message reaches the whole team again, and only the team.
    client.post(f"/api/messages/{reply['id']}/reply", json={"body": "Great, 11am?"}, headers=h(buyer))
    assert len(client.get("/api/messages", headers=h(owner)).json()) == 3
    outsider = register_user("outsider@example.com")
    assert client.post(f"/api/messages/{msg['id']}/reply", json={"body": "hi"}, headers=h(outsider)).status_code == 404
    assert client.post(f"/api/listings/{car['id']}/messages", json={"body": "hi"}, headers=h(staff)).status_code == 403


def test_private_seller_messages_unchanged(client, register_user):
    seller = register_user("seller@example.com", role="seller")
    buyer = register_user("buyer@example.com")
    car = create_car(client, seller["access_token"])
    msg = client.post(f"/api/listings/{car['id']}/messages", json={"body": "Hello"}, headers=h(buyer)).json()
    assert msg["customer"] is None
    reply = client.post(f"/api/messages/{msg['id']}/reply", json={"body": "Hi"}, headers=h(seller)).json()
    assert reply["recipient"]["id"] == buyer["user"]["id"]


# ---------------------------------------------------------------- dashboard views per day
def test_dashboard_views_per_day(client, owner, dealer):  # noqa: F811
    car = create_car(client, owner["access_token"])
    for device in ("a" * 32, "b" * 32):
        client.cookies.set("cv_device", device, path="/api/listings")
        client.post(f"/api/listings/{car['id']}/view")
    client.cookies.clear()
    dash = client.get("/api/dealers/me/dashboard", headers=h(owner)).json()
    assert len(dash["views_daily"]) == 30
    assert dash["views_daily"][-1]["views"] == 2 and sum(d["views"] for d in dash["views_daily"]) == 2
    assert dash["rating_avg"] is None and dash["rating_count"] == 0


# ---------------------------------------------------------------- reviews
def test_reviews_need_contact_and_update_the_rating(client, owner, dealer, register_user):  # noqa: F811
    buyer = register_user("buyer@example.com", full_name="Meera Buyer")
    stranger = register_user("stranger@example.com")
    car = create_car(client, owner["access_token"])
    url = "/api/dealers/sharma-motors/reviews"

    # Only buyers who contacted the dealer may review; the team can't review itself.
    assert client.get(url, headers=h(buyer)).json()["can_review"] is False
    assert client.put(url, json={"rating": 5}, headers=h(stranger)).status_code == 403
    assert client.put(url, json={"rating": 5}, headers=h(owner)).status_code == 403
    assert client.put(url, json={"rating": 6}, headers=h(buyer)).status_code == 422

    book(client, buyer, car["id"])
    assert client.get(url, headers=h(buyer)).json()["can_review"] is True
    res = client.put(url, json={"rating": 4, "comment": "  Honest and quick  "}, headers=h(buyer))
    assert res.status_code == 200 and res.json()["author"] == "Meera B." and res.json()["comment"] == "Honest and quick"
    assert "★★★★☆" in notes(client, owner)[0]["title"]

    # Posting again updates the same review.
    client.put(url, json={"rating": 5, "comment": "Bought it!"}, headers=h(buyer))
    listing = client.get(url).json()
    assert listing["rating_count"] == 1 and listing["rating_avg"] == 5.0 and listing["breakdown"]["5"] == 1
    assert listing["items"][0]["is_mine"] is False  # anonymous viewer
    assert client.get(url, headers=h(buyer)).json()["mine"]["rating"] == 5
    assert client.get(url, headers=h(owner)).json()["is_team"] is True

    showroom = client.get("/api/dealers/sharma-motors").json()
    assert showroom["rating_avg"] == 5.0 and showroom["rating_count"] == 1
    assert client.get("/api/dealers").json()["items"][0]["rating_count"] == 1

    # The dealer replies publicly; the buyer is told.
    review_id = listing["items"][0]["id"]
    assert client.post(f"{url}/{review_id}/reply", json={"reply": "Thanks!"}, headers=h(buyer)).status_code == 403
    assert client.post(f"{url}/{review_id}/reply", json={"reply": "Thanks, Meera!"}, headers=h(owner)).json()["reply"] == "Thanks, Meera!"
    assert notes(client, buyer)[0]["type"] == "dealer_review"

    assert client.delete(url, headers=h(buyer)).status_code == 204
    assert client.get(url).json()["rating_count"] == 0
    assert client.delete(url, headers=h(buyer)).status_code == 404
    assert client.get("/api/dealers/nope/reviews").status_code == 404
