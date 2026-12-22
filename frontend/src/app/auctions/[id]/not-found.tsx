import AuctionDetail from "./AuctionDetail";

/**
 * Sent with a 404 status when the public can't see this auction. The browser still asks the API as the
 * signed-in user, because owners and admins may open auctions that are in review, sold or hidden;
 * everyone else gets that component's own "not found" message.
 */
export default function NotFound() {
  return <AuctionDetail />;
}
