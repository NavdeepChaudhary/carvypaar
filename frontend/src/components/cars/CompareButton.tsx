"use client";

import { clsx } from "clsx";
import { Check, GitCompareArrows } from "lucide-react";
import { toast } from "sonner";

import { MAX_COMPARE, toggleCompare, useCompare } from "@/lib/compare";

/** "Compare" toggle for a car; the tray at the bottom of the page links to /compare. */
export function CompareButton({ carId, className }: { carId: number; className?: string }) {
  const ids = useCompare();
  const added = ids.includes(carId);
  return (
    <button
      type="button"
      aria-pressed={added}
      onClick={() => {
        if (!toggleCompare(carId)) toast.error(`You can compare up to ${MAX_COMPARE} cars. Remove one first.`);
        else if (!added) toast.success("Added to compare");
      }}
      className={clsx(
        "flex h-12 w-full items-center justify-center gap-2 rounded-xl border font-semibold transition-colors",
        added ? "border-accent bg-accent/10 text-ink" : "border-line hover:border-accent hover:text-ink",
        className,
      )}
    >
      {added ? <Check className="h-4 w-4" aria-hidden /> : <GitCompareArrows className="h-4 w-4" aria-hidden />}
      {added ? "Added to compare" : "Compare"}
    </button>
  );
}
