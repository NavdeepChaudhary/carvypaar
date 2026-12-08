"use client";

import { clsx } from "clsx";
import { ExternalLink, Search, Store } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { DealerLogo } from "@/components/dealers/DealerLogo";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { TextArea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError } from "@/lib/api";
import { DEALER_STATUS_LABEL, adminDealersApi } from "@/lib/dealers";
import { timeAgo } from "@/lib/format";
import type { AdminDealerRow, DealershipStatus, Page } from "@/lib/types";

const FILTERS: { id: DealershipStatus | ""; label: string }[] = [
  { id: "pending", label: "Waiting for review" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
  { id: "suspended", label: "Suspended" },
  { id: "", label: "All" },
];

const PILL: Record<DealershipStatus, string> = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  approved: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  rejected: "bg-red-500/15 text-red-700 dark:text-red-400",
  suspended: "bg-muted/15 text-muted",
};

const ACTION = "inline-flex h-8 items-center rounded-lg px-3 text-xs font-bold text-white transition disabled:opacity-50";

/** Review dealer applications; suspend or reinstate approved dealers. */
export function DealersTable() {
  const [status, setStatus] = useState<DealershipStatus | "">("pending");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<AdminDealerRow> | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [asking, setAsking] = useState<{ row: AdminDealerRow; kind: "reject" | "suspend" } | null>(null);
  const [reason, setReason] = useState("");

  const load = useCallback(() =>
    adminDealersApi.list({ status, q: query || undefined, page }).then(setData)
      .catch((e) => toast.error(e instanceof ApiError ? e.message : "Couldn't load dealers")), [status, query, page]);
  useEffect(() => { load(); }, [load]);

  const act = async (id: number, action: () => Promise<unknown>, done: string) => {
    setBusy(id);
    try {
      await action();
      toast.success(done);
      await load();
      return true;
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Action failed");
      return false;
    } finally {
      setBusy(null);
    }
  };

  const submitReason = async (e: FormEvent) => {
    e.preventDefault();
    if (!asking || reason.trim().length < 3) return;
    const { row, kind } = asking;
    const id = row.dealership.id;
    const ok = kind === "reject"
      ? await act(id, () => adminDealersApi.reject(id, reason.trim()), "Application rejected. The dealer was told why.")
      : await act(id, () => adminDealersApi.suspend(id, reason.trim()), "Dealer suspended");
    if (ok) { setAsking(null); setReason(""); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter dealers">
          {FILTERS.map((f) => (
            <button key={f.id || "all"} type="button" role="tab" aria-selected={status === f.id}
              onClick={() => { setStatus(f.id); setPage(1); }}
              className={clsx("h-10 rounded-xl px-4 text-sm font-semibold transition-colors",
                status === f.id ? "bg-accent text-on-accent shadow-glow" : "border border-line bg-surface hover:border-accent")}>
              {f.label}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); setPage(1); }} role="search" className="relative lg:w-72">
          <label htmlFor="admin-dealer-search" className="sr-only">Search dealers by name or city</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input id="admin-dealer-search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} placeholder="Name or city"
            className="h-10 w-full rounded-xl border border-line bg-elevated/60 pl-9 pr-3 text-sm focus:border-accent focus:outline-none" />
        </form>
      </div>

      {!data ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : data.items.length === 0 ? (
        <EmptyState icon={Store} title={status === "pending" ? "No applications waiting" : "No dealers here"} />
      ) : (
        <>
          <div className="glass overflow-x-auto rounded-2xl">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="border-b border-line bg-elevated/60 text-xs uppercase tracking-wide text-muted">
                <tr>{["Dealer", "Owner", "Contact", "GSTIN", "Team / cars", "Status", "Applied", "Actions"].map((h) => (
                  <th key={h} scope="col" className="px-4 py-3 font-semibold">{h}</th>
                ))}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.items.map((row) => {
                  const d = row.dealership;
                  const locked = busy === d.id;
                  return (
                    <tr key={d.id} className="align-top">
                      <td className="px-4 py-3">
                        <div className="flex items-start gap-3">
                          <DealerLogo dealer={d} className="h-10 w-10 text-sm" />
                          <div className="min-w-0">
                            {d.status === "approved" ? (
                              <Link href={`/dealers/${d.slug}`} target="_blank" className="font-semibold hover:text-ink">
                                {d.name} <ExternalLink className="inline h-3 w-3" aria-label="(opens in a new tab)" />
                              </Link>
                            ) : <p className="font-semibold">{d.name}</p>}
                            <p className="max-w-[16rem] text-xs text-muted">{d.address}, {d.city}</p>
                            {d.website && <a href={d.website} target="_blank" rel="noopener noreferrer nofollow" className="text-xs text-ink hover:underline">{d.website.replace(/^https?:\/\//, "")}</a>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">{row.owner_name}<span className="block text-xs text-muted">{row.owner_email}</span></td>
                      <td className="whitespace-nowrap px-4 py-3">{d.phone}{d.email && <span className="block text-xs text-muted">{d.email}</span>}</td>
                      <td className="px-4 py-3 font-mono text-xs">{d.gst_number ?? <span className="font-sans text-muted">Not given</span>}</td>
                      <td className="px-4 py-3 tabular-nums">{row.members} / {row.cars}</td>
                      <td className="px-4 py-3">
                        <span className={clsx("rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide", PILL[d.status])}>{DEALER_STATUS_LABEL[d.status]}</span>
                        {d.rejection_reason && <p className="mt-1 max-w-[12rem] text-xs text-muted">{d.rejection_reason}</p>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted">{timeAgo(d.created_at)}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          {(d.status === "pending" || d.status === "rejected" || d.status === "suspended") && (
                            <button type="button" disabled={locked} className={clsx(ACTION, "bg-emerald-600 hover:bg-emerald-500")}
                              onClick={() => act(d.id, () => adminDealersApi.approve(d.id), d.status === "suspended" ? "Dealer reinstated" : "Approved. Their showroom is live.")}>
                              {d.status === "suspended" ? "Reinstate" : "Approve"}
                            </button>
                          )}
                          {d.status === "pending" && (
                            <button type="button" disabled={locked} className={clsx(ACTION, "bg-red-600 hover:bg-red-500")}
                              onClick={() => { setAsking({ row, kind: "reject" }); setReason(""); }}>Reject</button>
                          )}
                          {d.status === "approved" && (
                            <button type="button" disabled={locked} className={clsx(ACTION, "bg-slate-500 hover:bg-slate-400")}
                              onClick={() => { setAsking({ row, kind: "suspend" }); setReason(""); }}>Suspend</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} pages={data.pages} onChange={setPage} />
        </>
      )}

      <Modal open={!!asking} onClose={() => setAsking(null)}
        title={asking?.kind === "suspend" ? "Suspend this dealer" : "Reject this application"}
        description={asking ? (asking.kind === "suspend"
          ? <>{asking.row.dealership.name}&apos;s showroom and dealer badge are hidden, and the team loses shared access to its cars. You can reinstate them later.</>
          : <>{asking.row.dealership.name} sees this reason and can edit their details and re-apply.</>) : undefined}>
        <form onSubmit={submitReason} className="space-y-4">
          <TextArea label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} required hint={`${reason.length}/500`} />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setAsking(null)}>Cancel</Button>
            <Button type="submit" disabled={reason.trim().length < 3} loading={busy === asking?.row.dealership.id}>
              {asking?.kind === "suspend" ? "Suspend" : "Reject"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
