import { clsx } from "clsx";
import { ShieldCheck } from "lucide-react";

import { INSPECTION_AREAS } from "@/lib/engagement";
import type { Inspection, InspectionVerdict } from "@/lib/types";

const VERDICT: Record<InspectionVerdict, { label: string; className: string }> = {
  good: { label: "Good", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  fair: { label: "Fair", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  attention: { label: "Needs attention", className: "bg-red-500/15 text-red-700 dark:text-red-400" },
};

/** The CarVypaar inspection report shown on a certified car's page. */
export function CertifiedPanel({ inspection }: { inspection: Inspection }) {
  return (
    <section className="glass rounded-2xl border-l-4 border-l-emerald-500 p-6" aria-labelledby="certified-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="certified-title" className="flex items-center gap-2 font-display text-lg font-bold">
          <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden /> CarVypaar Certified
        </h2>
        <p className="font-display text-2xl font-extrabold tabular-nums">{inspection.score}<span className="text-sm text-muted">/100</span></p>
      </div>
      <p className="mt-1 text-xs text-muted">
        Inspected by our team · updated {new Date(inspection.updated_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
      </p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {INSPECTION_AREAS.map((a) => {
          const v = VERDICT[inspection.checklist[a.id] ?? "good"];
          return (
            <li key={a.id} className="flex items-center justify-between gap-3 rounded-lg bg-elevated/60 px-3 py-2 text-sm">
              <span>{a.label}</span>
              <span className={clsx("rounded-full px-2 py-0.5 text-[11px] font-bold uppercase", v.className)}>{v.label}</span>
            </li>
          );
        })}
      </ul>
      {inspection.notes && <p className="mt-4 whitespace-pre-line text-sm">{inspection.notes}</p>}
    </section>
  );
}
