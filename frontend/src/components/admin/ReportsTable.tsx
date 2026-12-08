"use client";

import { clsx } from "clsx";
import { ExternalLink, Flag } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError } from "@/lib/api";
import { REPORT_REASONS, engagementApi } from "@/lib/engagement";
import { timeAgo } from "@/lib/format";
import type { AdminReportRow, Page } from "@/lib/types";

type Box = "open" | "resolved" | "dismissed" | "all";
const BOXES: { id: Box; label: string }[] = [
  { id: "open", label: "Open" }, { id: "resolved", label: "Resolved" }, { id: "dismissed", label: "Dismissed" }, { id: "all", label: "All" },
];
const ACTION = "inline-flex h-8 items-center rounded-lg px-3 text-xs font-bold text-white transition disabled:opacity-50";
const reasonLabel = (id: string) => REPORT_REASONS.find((r) => r.id === id)?.label.split(" (")[0] ?? id;

/** Listings users reported. Open the car to act on it (edit, reject or delete), then close the report. */
export function ReportsTable() {
  const [box, setBox] = useState<Box>("open");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<AdminReportRow> | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(() => engagementApi.adminReports(box, page).then(setData)
    .catch((e) => toast.error(e instanceof ApiError ? e.message : "Couldn't load reports")), [box, page]);
  useEffect(() => { load(); }, [load]);

  const close = async (r: AdminReportRow, status: "resolved" | "dismissed") => {
    const resolution = window.prompt(status === "resolved" ? "What did you do? (e.g. Removed the listing)" : "Why dismiss it? (optional)") ?? null;
    if (resolution === null) return;
    setBusy(r.id);
    try {
      await engagementApi.resolveReport(r.id, status, resolution);
      toast.success(status === "resolved" ? "Marked resolved" : "Dismissed");
      await load();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Action failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter reports">
        {BOXES.map((b) => (
          <button key={b.id} type="button" role="tab" aria-selected={box === b.id} onClick={() => { setBox(b.id); setPage(1); }}
            className={clsx("h-10 rounded-xl px-4 text-sm font-semibold transition-colors",
              box === b.id ? "bg-accent text-on-accent shadow-glow" : "border border-line bg-surface hover:border-accent")}>
            {b.label}
          </button>
        ))}
      </div>
      {!data ? <Skeleton className="h-64 rounded-2xl" /> : data.items.length === 0 ? (
        <EmptyState icon={Flag} title={box === "open" ? "No open reports" : "Nothing here"} body="Reports buyers send about listings appear here." />
      ) : (
        <>
          <div className="glass overflow-x-auto rounded-2xl">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-line bg-elevated/60 text-xs uppercase tracking-wide text-muted">
                <tr>{["Car", "Reason", "Reported by", "When", "Status", "Actions"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-semibold">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.items.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="px-4 py-3">
                      <Link href={`/cars/${r.listing_id}`} target="_blank" className="font-semibold hover:text-ink">
                        {r.listing_title} <ExternalLink className="inline h-3 w-3" aria-label="(opens in a new tab)" />
                      </Link>
                      <p className="text-xs text-muted">Listing is {r.listing_status}{r.open_reports_on_listing > 1 ? ` · ${r.open_reports_on_listing} open reports` : ""}</p>
                    </td>
                    <td className="max-w-[18rem] px-4 py-3">
                      <p className="font-semibold">{reasonLabel(r.reason)}</p>
                      {r.details && <p className="text-xs text-muted">{r.details}</p>}
                    </td>
                    <td className="px-4 py-3">{r.reporter_name}<span className="block text-xs text-muted">{r.reporter_email}</span></td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted">{timeAgo(r.created_at)}</td>
                    <td className="px-4 py-3 capitalize">{r.status}{r.resolution && <span className="block text-xs normal-case text-muted">{r.resolution}</span>}</td>
                    <td className="px-4 py-3">
                      {r.status === "open" && (
                        <div className="flex gap-2">
                          <button type="button" disabled={busy === r.id} className={clsx(ACTION, "bg-emerald-600 hover:bg-emerald-500")} onClick={() => close(r, "resolved")}>Resolved</button>
                          <button type="button" disabled={busy === r.id} className={clsx(ACTION, "bg-slate-500 hover:bg-slate-400")} onClick={() => close(r, "dismissed")}>Dismiss</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} pages={data.pages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
