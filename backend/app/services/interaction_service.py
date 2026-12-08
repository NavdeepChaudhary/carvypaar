"""Offers ("Make offer") and contact messages ("Contact seller")."""
from __future__ import annotations

from decimal import Decimal
from typing import Literal

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.security import utcnow
from app.models import (
    Listing,
    ListingStatus,
    ListingType,
    Message,
    NotificationType,
    Offer,
    OfferStatus,
    User,
)
from app.schemas.interaction import MessageRead, OfferRead
from app.schemas.user import PublicUser
from app.services import loyalty_service as loyalty
from app.services.listing_service import (
    ListingError,
    approved_dealership_id,
    dealership_brief,
    is_owner,
    seller_side_ids,
)
from app.services.notification_service import notify


def _fmt_money(amount: object) -> str:
    return f"₹{float(amount):,.0f}"  # type: ignore[arg-type]


# ---------------------------------------------------------------- offers
def to_offer_read(offer: Offer) -> OfferRead:
    listing = offer.listing
    return OfferRead(
        id=offer.id,
        listing_id=listing.id,
        listing_title=listing.title,
        listing_price=listing.price,
        cover_image=listing.images[0].url if listing.images else None,
        buyer=PublicUser.model_validate(offer.buyer),
        amount=offer.amount,
        message=offer.message,
        status=offer.status,
        points_used=offer.points_used,
        points_discount=loyalty.points_to_rupees(offer.points_used),
        created_at=offer.created_at,
        updated_at=offer.updated_at,
    )


def _offer_query():  # type: ignore[no-untyped-def]
    return select(Offer).options(
        selectinload(Offer.listing).selectinload(Listing.images), selectinload(Offer.buyer)
    )


def make_offer(db: Session, buyer: User, listing: Listing, amount, message: str | None, points: int = 0) -> Offer:  # type: ignore[no-untyped-def]
    if is_owner(listing, buyer):
        raise ListingError("You can't make an offer on your own listing", 403)
    if listing.status != ListingStatus.ACTIVE:
        raise ListingError("This listing is not accepting offers", 409)
    if listing.listing_type != ListingType.SALE:
        raise ListingError("Auction listings take bids, not offers", 409)

    # One live offer per buyer per listing: a new offer replaces the pending one.
    existing = db.scalar(
        select(Offer).where(
            Offer.listing_id == listing.id, Offer.buyer_id == buyer.id, Offer.status == OfferStatus.PENDING
        )
    )
    # Points held by the offer being replaced come back first, so they can be reused here.
    points = loyalty.validate_points(db, buyer, points, Decimal(str(amount)),
                                     extra_available=existing.points_used if existing else 0)
    if existing:
        existing.status = OfferStatus.WITHDRAWN
        loyalty.release_offer(db, existing, "replaced by a new offer")

    offer = Offer(listing_id=listing.id, buyer_id=buyer.id, amount=amount, message=message, points_used=points)
    db.add(offer)
    db.flush()
    db.refresh(offer, ["listing"])
    loyalty.hold_for_offer(db, offer)
    points_note = (
        f"The buyer is using {_fmt_money(loyalty.points_to_rupees(points))} of CarVypaar points. "
        "If you accept, you still receive the full offer: CarVypaar pays that part."
        if points else ""
    )
    notify(
        db,
        listing.seller_id,
        NotificationType.OFFER_RECEIVED,
        title=f"New offer: {_fmt_money(amount)} for your {listing.year} {listing.make} {listing.model}",
        body=" ".join(x for x in (message or "", points_note) if x),
        link="/garage?tab=offers",
        data={"offer_id": offer.id, "listing_id": listing.id},
    )
    db.commit()
    return db.scalar(_offer_query().where(Offer.id == offer.id))  # type: ignore[return-value]


def list_offers(db: Session, user: User, box: Literal["received", "sent"]) -> list[Offer]:
    stmt = _offer_query()
    if box == "received":
        # Dealer teams share their inbox: offers on any of the dealership's cars.
        mine = Listing.seller_id == user.id
        dealership_id = approved_dealership_id(user)
        if dealership_id is not None:
            mine = or_(mine, Listing.dealership_id == dealership_id)
        stmt = stmt.join(Listing, Listing.id == Offer.listing_id).where(mine)
    else:
        stmt = stmt.where(Offer.buyer_id == user.id)
    return list(db.scalars(stmt.order_by(Offer.created_at.desc(), Offer.id.desc()).limit(200)))


def update_offer_status(db: Session, user: User, offer_id: int, status: str) -> Offer:
    offer = db.scalar(_offer_query().where(Offer.id == offer_id))
    if offer is None:
        raise ListingError("Offer not found", 404)
    is_seller = is_owner(offer.listing, user)
    is_buyer = offer.buyer_id == user.id
    if not (is_seller or is_buyer):
        raise ListingError("Offer not found", 404)
    if offer.status != OfferStatus.PENDING:
        raise ListingError(f"This offer is already {offer.status.value}", 409)

    target = OfferStatus(status)
    if target in (OfferStatus.ACCEPTED, OfferStatus.REJECTED) and not is_seller:
        raise ListingError("Only the seller can accept or reject an offer", 403)
    if target == OfferStatus.WITHDRAWN and not is_buyer:
        raise ListingError("Only the buyer can withdraw an offer", 403)

    offer.status = target
    listing = offer.listing
    if target != OfferStatus.ACCEPTED:
        loyalty.release_offer(db, offer, target.value)
    if target == OfferStatus.WITHDRAWN:
        notify(db, listing.seller_id, NotificationType.OFFER_UPDATED,
               title=f"An offer on your {listing.make} {listing.model} was withdrawn",
               link="/garage?tab=offers", data={"offer_id": offer.id})
    else:
        verb = "accepted" if target == OfferStatus.ACCEPTED else "declined"
        notify(db, offer.buyer_id, NotificationType.OFFER_UPDATED,
               title=f"Your {_fmt_money(offer.amount)} offer was {verb}",
               body=f"{listing.year} {listing.make} {listing.model}",
               link=f"/cars/{listing.id}", data={"offer_id": offer.id, "listing_id": listing.id})
    db.commit()
    return offer


# ---------------------------------------------------------------- messages
def _customer_id(m: Message) -> int | None:
    """For a dealer car, the participant who isn't on the dealer team (the buyer)."""
    if dealership_brief(m.listing) is None:
        return None
    team = seller_side_ids(m.listing)
    for user_id in (m.sender_id, m.recipient_id):
        if user_id not in team:
            return user_id
    return None


def to_message_read(m: Message, viewer: User) -> MessageRead:
    customer_id = _customer_id(m)
    customer = m.sender if customer_id == m.sender_id else m.recipient if customer_id == m.recipient_id else None
    return MessageRead(
        id=m.id,
        listing_id=m.listing_id,
        listing_title=m.listing.title,
        sender=PublicUser.model_validate(m.sender),
        recipient=PublicUser.model_validate(m.recipient),
        body=m.body,
        read_at=m.read_at,
        created_at=m.created_at,
        customer=PublicUser.model_validate(customer) if customer is not None else None,
        via_team=viewer.id not in (m.sender_id, m.recipient_id),
    )


def _message_query():  # type: ignore[no-untyped-def]
    return select(Message).options(
        selectinload(Message.listing).selectinload(Listing.dealership),
        selectinload(Message.sender),
        selectinload(Message.recipient),
    )


def _send(db: Session, *, listing: Listing, sender: User, recipient_id: int, body: str) -> Message:
    msg = Message(listing_id=listing.id, sender_id=sender.id, recipient_id=recipient_id, body=body)
    db.add(msg)
    db.flush()
    # A message to a dealer car reaches the whole team (not the teammate who sent it).
    team = seller_side_ids(listing)
    to_notify = (team | {recipient_id}) - {sender.id} if recipient_id in team else {recipient_id}
    for user_id in sorted(to_notify):
        notify(
            db,
            user_id,
            NotificationType.MESSAGE,
            title=f"{sender.full_name} sent you a message",
            body=body[:200],
            link="/garage?tab=messages",
            data={"message_id": msg.id, "listing_id": listing.id},
        )
    db.commit()
    return db.scalar(_message_query().where(Message.id == msg.id))  # type: ignore[return-value]


def contact_seller(db: Session, sender: User, listing: Listing, body: str) -> Message:
    if is_owner(listing, sender):
        raise ListingError("This is your own listing", 403)
    if listing.status != ListingStatus.ACTIVE:
        raise ListingError("This listing is no longer available", 409)
    return _send(db, listing=listing, sender=sender, recipient_id=listing.seller_id, body=body)


def reply(db: Session, user: User, message_id: int, body: str) -> Message:
    original = db.scalar(_message_query().where(Message.id == message_id))
    if original is None:
        raise ListingError("Message not found", 404)
    party = user.id in (original.sender_id, original.recipient_id)
    on_team = is_owner(original.listing, user)
    if not (party or on_team):
        raise ListingError("Message not found", 404)
    customer_id = _customer_id(original)
    if on_team and customer_id is not None:
        other = customer_id  # anyone on the team answers the buyer
    else:
        other = original.sender_id if original.recipient_id == user.id else original.recipient_id
    return _send(db, listing=original.listing, sender=user, recipient_id=other, body=body)


def list_messages(db: Session, user: User) -> list[Message]:
    mine = or_(Message.sender_id == user.id, Message.recipient_id == user.id)
    dealership_id = approved_dealership_id(user)
    if dealership_id is not None:
        team_cars = select(Listing.id).where(Listing.dealership_id == dealership_id)
        mine = or_(mine, Message.listing_id.in_(team_cars))
    return list(
        db.scalars(
            _message_query()
            .where(mine)
            .order_by(Message.created_at.desc(), Message.id.desc())
            .limit(200)
        )
    )


def mark_message_read(db: Session, user: User, message_id: int) -> None:
    msg = db.scalar(_message_query().where(Message.id == message_id))
    if msg is None:
        raise ListingError("Message not found", 404)
    team_inbox = is_owner(msg.listing, user) and msg.recipient_id in seller_side_ids(msg.listing)
    if msg.recipient_id != user.id and not team_inbox:
        raise ListingError("Message not found", 404)
    if msg.read_at is None:
        msg.read_at = utcnow()
        db.commit()
