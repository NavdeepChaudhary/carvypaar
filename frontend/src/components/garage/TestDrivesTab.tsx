"use client";

import { clsx } from "clsx";
import { CalendarClock, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { CarImage } from "@/components/cars/CarImage";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError } from "@/lib/api";
import { formatSlot, phoneDigits, testDrivesApi, whatsappLink } from "@/lib/testDrives";
import type { TestDrive, TestDriveStatus } from "@/lib/types";

const STATUS: Record<TestDriveStatus, { label: string; className: string }> = {
  requested: { label: "Waiting for reply", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  confirmed: { label: "Confirmed", className: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
  declined: { label: "Declined", className: "bg-accent/15 text-ink" },
  cancelled: { label: "Cancelled", className: "bg-muted/15 text-muted" },
};

const LINK = "inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-semibold hover:border-accent hover:text-ink";

/** Test drives: requests for my cars (received) and ones I booked (sent). */
export function TestDrivesTab() {
  const [box, setBox] = useState<"received" | "sent">("received");
  const [items, setItems] = useState<TestDrive[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    setItems(null);
    testDrivesApi.list(box).then(setItems).catch(() => setItems([]));
  }, [box]);

  const act = async (td: TestDrive, status: "confirmed" | "declined" | "cancelled") => {
    setBusy(td.id);
    try {
      const updated = await testDrivesApi.setStatus(td.id, status);
      setItems((list) => list?.map((t) => (t.id === td.id ? updated : t)) ?? null);
      toast.success(status === "confirmed" ? "Confirmed. The buyer has been told." : status === "declined" ? "Declined" : "Cancelled");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't update the test drive");
    } finally {
      setBusy(null);
    }
  };

  const now = Date.now();

  return (
    <div>
      <div className="mb-5 inline-flex rounded-xl border border-line p-1" role="tablist" aria-label="Test drive box">
        {([["received", "For my cars"], ["sent", "I booked"]] as const).map(([b, label]) => (
          <button key={b} type="button" role="tab" aria-selected={box === b} onClick={() => setBox(b)}
            className={clsx("rounded-lg px-4 py-2 text-sm font-semibold transition-colors",
              box === b ? "bg-accent text-on-accent" : "text-muted hover:text-fg")}>
            {label}
          </button>
        ))}
      </div>

      {!items ? (
        <div className="space-y-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
      ) : !items.length ? (
        <EmptyState icon={CalendarClock} title={box === "received" ? "No test drive requests" : "No test drives booked"}
          body={box === "received" ? "When buyers ask to see your cars, the requests show up here." : "Open any car and tap “Book test drive” to pick a time."} />
      ) : (
        <ul className="space-y-3">
          {items.map((td) => {
            const past = new Date(td.scheduled_at).getTime() < now;
            const st = STATUS[td.status];
            const open = td.status === "requested" || td.status === "confirmed";
            const otherPhone = td.is_seller ? td.phone : td.contact_phone;
            return (
              <li key={td.id} className={clsx("glass flex flex-col gap-4 rounded-2xl p-4 lg:flex-row lg:items-center", past && "opacity-70")}>
                <Link href={`/cars/${td.listing_id}`} className="flex min-w-0 flex-1 items-center gap-4">
                  <CarImage src={td.cover_image} alt={td.listing_title} className="h-16 w-24 shrink-0 rounded-xl" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold hover:text-ink">{td.listing_title}</p>
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                      <CalendarClock className="h-4 w-4" aria-hidden /> {formatSlot(td.scheduled_at)}{past ? " (past)" : ""}
                    </p>
                    <p className="text-xs text-muted">
                      {td.is_seller ? `${td.buyer.full_name} · ${td.phone}` : `${td.seller_name} · ${td.location}`}
                    </p>
                    {td.note && <p className="mt-1 line-clamp-2 text-sm text-fg/80">“{td.note}”</p>}
                    {td.seller_note && <p className="mt-1 text-sm text-fg/80">Seller: {td.seller_note}</p>}
                  </div>
                </Link>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={clsx("rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider", st.className)}>{st.label}</span>
                  {otherPhone && open && (
                    <>
                      <a href={`tel:+${phoneDigits(otherPhone)}`} className={LINK}><Phone className="h-3.5 w-3.5" aria-hidden /> Call</a>
                      <a href={whatsappLink(otherPhone, `Hi, about the test drive of the ${td.listing_title} on ${formatSlot(td.scheduled_at)} (CarVypaar).`)}
                        target="_blank" rel="noopener noreferrer" className={LINK}>
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden /> WhatsApp
                      </a>
                    </>
                  )}
                  {!past && td.is_seller && td.status === "requested" && (
                    <>
                      <Button size="sm" loading={busy === td.id} onClick={() => act(td, "confirmed")}>Confirm</Button>
                      <Button size="sm" variant="outline" disabled={busy === td.id} onClick={() => act(td, "declined")}>Decline</Button>
                    </>
                  )}
                  {!past && open && (!td.is_seller || td.status === "confirmed") && (
                    <Button size="sm" variant="outline" loading={busy === td.id} onClick={() => act(td, "cancelled")}>Cancel</Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
