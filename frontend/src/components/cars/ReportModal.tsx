"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/Button";
import { TextArea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { ApiError } from "@/lib/api";
import { REPORT_REASONS, engagementApi } from "@/lib/engagement";
import type { ReportReason } from "@/lib/types";

/** "Report this listing": the reason goes to the admins. */
export function ReportModal({ listingId, open, onClose }: { listingId: number; open: boolean; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reason) return;
    setBusy(true);
    try {
      await engagementApi.report(listingId, reason, details.trim());
      toast.success("Thanks for telling us. Our team will check this car.");
      setReason(null);
      setDetails("");
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't send the report");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Report this listing" description="What's wrong with it? Only our team sees your report.">
      <form onSubmit={submit} className="space-y-4">
        <fieldset className="space-y-2">
          <legend className="sr-only">Reason</legend>
          {REPORT_REASONS.map((r) => (
            <label key={r.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-3 text-sm hover:border-accent has-[:checked]:border-accent has-[:checked]:bg-accent/10">
              <input type="radio" name="reason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} className="accent-accent" />
              {r.label}
            </label>
          ))}
        </fieldset>
        <TextArea label="Details (optional)" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} rows={3}
          placeholder="e.g. The seller asked me to pay a booking amount by UPI before seeing the car." />
        <div className="flex justify-end gap-3">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy} disabled={!reason}>Send report</Button>
        </div>
      </form>
    </Modal>
  );
}
