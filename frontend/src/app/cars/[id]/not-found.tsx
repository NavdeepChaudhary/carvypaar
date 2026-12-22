import CarDetail from "./CarDetail";

/**
 * Sent with a 404 status when the public can't see this car. The browser still asks the API as the
 * signed-in user, because owners and admins may open cars that are in review, sold or hidden;
 * everyone else gets that component's own "not found" message.
 */
export default function NotFound() {
  return <CarDetail />;
}
