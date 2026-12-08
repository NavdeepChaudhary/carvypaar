"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/Button";
import { Input, TextArea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import { formatSlot, testDrivesApi } from "@/lib/testDrives";
import type { ListingDetail } from "@/lib/types";

// Half-hour slots from 10 am to 7 pm.
const SLOTS = Array.from({ length: 19 }, (_, i) => {
  const minutes = 10 * 60 + i * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
});

function slotLabel(slot: string): string {
  const [h, m] = slot.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

/** The next 14 days, as local YYYY-MM-DD with a short label. */
function upcomingDays(): { value: string; day: string; date: string }[] {
  const out = [];
  const today = new Date();
  for (let i = 0; i < 14; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    out.push({
      value,
      day: i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toLocaleDateString("en-IN", { weekday: "short" }),
      date: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
    });
  }
  return out;
}

const toDate = (day: string, slot: string) => {
  const [y, mo, d] = day.split("-").map(Number);
  const [h, mi] = slot.split(":").map(Number);
  return new Date(y, mo - 1, d, h, mi);
};

/** Pick a day and time for a test drive; the seller confirms. */
export function TestDriveModal({ car, open, onClose }: { car: ListingDetail; open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const days = useMemo(upcomingDays, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- refresh each time it opens
  const [day, setDay] = useState(days[1].value);
  const [slot, setSlot] = useState("11:00");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (open) {
      setDay(days[1].value);
      setSlot("11:00");
      setPhone(user?.phone ?? "");
    }
  }, [open, days, user?.phone]);

  const soonest = Date.now() + 60 * 60 * 1000; // at least an hour's notice
  const free = (s: string) => toDate(day, s).getTime() >= soonest;
  const chosen = toDate(day, slot);
  const valid = free(slot) && phone.trim().length >= 7;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setSending(true);
    try {
      await testDrivesApi.book(car.id, { scheduled_at: chosen.toISOString(), phone: phone.trim(), note: note.trim() || undefined });
      toast.success("Test drive requested. You'll get a notification when the seller confirms.");
      setNote("");
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't book the test drive");
    } finally {
      setSending(false);
    }
  };

  const chip = "rounded-xl border px-3 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-35";

  return (
    <Modal open={open} onClose={onClose} title="Book a test drive"
      description={<>{car.dealership ? car.dealership.name : "The seller"} will confirm the time. Location: {car.location}.</>}>
      <form onSubmit={submit} className="space-y-5">
        <fieldset>
          <legend className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Day</legend>
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
            {days.map((d) => (
              <button key={d.value} type="button" aria-pressed={day === d.value} onClick={() => setDay(d.value)}
                className={clsx(chip, "flex shrink-0 flex-col items-center leading-tight",
                  day === d.value ? "border-accent bg-accent text-on-accent" : "border-line hover:border-accent")}>
                <span className="text-[11px] font-medium opacity-80">{d.day}</span>
                <span>{d.date}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Time</legend>
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {SLOTS.map((s) => (
              <button key={s} type="button" disabled={!free(s)} aria-pressed={slot === s} onClick={() => setSlot(s)}
                className={clsx(chip, slot === s && free(s) ? "border-accent bg-accent text-on-accent" : "border-line hover:border-accent")}>
                {slotLabel(s)}
              </button>
            ))}
          </div>
          {!free(slot) && <p className="mt-2 text-xs text-ink">Pick a time at least an hour from now.</p>}
        </fieldset>

        <Input label="Your phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} required
          autoComplete="tel" placeholder="+91 98765 43210" hint="Only the seller sees it, to confirm your visit." />
        <TextArea label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2}
          placeholder="I'd like to bring a mechanic along…" />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">{valid ? <>Requesting <strong>{formatSlot(chosen.toISOString())}</strong></> : null}</p>
          <div className="flex gap-3">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={sending} disabled={!valid}>Request test drive</Button>
          </div>
        </div>
        <p className="text-xs text-muted">See and manage your bookings in <Link href="/garage?tab=test-drives" className="font-semibold text-ink hover:underline">My garage → Test drives</Link>.</p>
      </form>
    </Modal>
  );
}
