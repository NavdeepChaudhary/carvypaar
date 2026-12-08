"use client";

import { clsx } from "clsx";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/Button";
import { Input, TextArea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { ApiError } from "@/lib/api";
import { INSPECTION_AREAS, engagementApi } from "@/lib/engagement";
import { listingsApi } from "@/lib/listings";
import type { InspectionVerdict, ListingCard } from "@/lib/types";

const VERDICTS: { id: InspectionVerdict; label: string; on: string }[] = [
  { id: "good", label: "Good", on: "bg-emerald-600 text-white border-emerald-600" },
  { id: "fair", label: "Fair", on: "bg-amber-500 text-white border-amber-500" },
  { id: "attention", label: "Attention", on: "bg-red-600 text-white border-red-600" },
];

/** Record (or remove) a CarVypaar inspection, which gives the car a Certified badge. */
export function CertifyModal({ car, onClose, onDone }: { car: ListingCard | null; onClose: () => void; onDone: () => void }) {
  const blank = Object.fromEntries(INSPECTION_AREAS.map((a) => [a.id, "good"])) as Record<string, InspectionVerdict>;
  const [checklist, setChecklist] = useState(blank);
  const [score, setScore] = useState("85");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!car) return;
    setChecklist(blank);
    setScore("85");
    setNotes("");
    if (car.is_certified) {
      listingsApi.get(car.id).then((d) => {
        if (d.inspection) {
          setChecklist({ ...blank, ...d.inspection.checklist });
          setScore(String(d.inspection.score));
          setNotes(d.inspection.notes);
        }
      }).catch(() => undefined);
    }
  }, [car]); // eslint-disable-line react-hooks/exhaustive-deps -- reset only when another car opens

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(done);
      onDone();
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't save the inspection");
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!car) return;
    void run(() => engagementApi.saveInspection(car.id, { score: Number(score), checklist, notes: notes.trim() }),
      "Saved. The car shows a Certified badge.");
  };

  return (
    <Modal open={!!car} onClose={onClose} title="CarVypaar inspection" description={car ? <>{car.title}</> : undefined}>
      <form onSubmit={submit} className="space-y-4">
        <ul className="space-y-2">
          {INSPECTION_AREAS.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 text-sm">
              <span>{a.label}</span>
              <div className="flex gap-1" role="radiogroup" aria-label={a.label}>
                {VERDICTS.map((v) => (
                  <button key={v.id} type="button" role="radio" aria-checked={checklist[a.id] === v.id}
                    onClick={() => setChecklist((c) => ({ ...c, [a.id]: v.id }))}
                    className={clsx("rounded-lg border px-2.5 py-1 text-xs font-semibold", checklist[a.id] === v.id ? v.on : "border-line hover:border-accent")}>
                    {v.label}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
        <Input label="Overall score (0-100)" type="number" min={0} max={100} value={score} onChange={(e) => setScore(e.target.value)} required />
        <TextArea label="Notes for buyers (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={3000} rows={3}
          placeholder="e.g. Original paint, service records verified, new tyres fitted in 2026." />
        <div className="flex flex-wrap justify-between gap-3">
          {car?.is_certified ? (
            <Button type="button" variant="ghost" disabled={busy}
              onClick={() => run(() => engagementApi.deleteInspection(car.id), "Certification removed")}>Remove certification</Button>
          ) : <span />}
          <div className="flex gap-3">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={busy} disabled={!(Number(score) >= 0 && Number(score) <= 100)}>Save inspection</Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
