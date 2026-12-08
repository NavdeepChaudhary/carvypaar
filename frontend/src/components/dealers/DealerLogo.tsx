import { clsx } from "clsx";

import type { DealershipBrief } from "@/lib/types";

/** The dealer's logo, or their initials on the accent gradient. */
export function DealerLogo({ dealer, className }: { dealer: Pick<DealershipBrief, "name" | "logo_url">; className?: string }) {
  const initials = dealer.name.split(/\s+/).map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return dealer.logo_url ? (
    // eslint-disable-next-line @next/next/no-img-element -- served by the API, already resized
    <img src={dealer.logo_url} alt="" className={clsx("shrink-0 rounded-2xl bg-white object-contain", className)} />
  ) : (
    <div aria-hidden className={clsx("grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-accent to-accent-deep font-display font-extrabold text-on-accent", className)}>
      {initials}
    </div>
  );
}
