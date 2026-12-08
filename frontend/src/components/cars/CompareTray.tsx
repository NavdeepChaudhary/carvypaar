"use client";

import { GitCompareArrows, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { clearCompare, useCompare } from "@/lib/compare";

/** A small floating bar while cars are picked for comparison. Hidden on /compare itself. */
export function CompareTray() {
  const ids = useCompare();
  const pathname = usePathname();
  if (!ids.length || pathname === "/compare") return null;
  return (
    <div className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-line bg-surface p-1.5 shadow-lift">
      <Link href="/compare" className="flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-bold text-on-accent hover:shadow-glow">
        <GitCompareArrows className="h-4 w-4" aria-hidden />
        Compare {ids.length} car{ids.length === 1 ? "" : "s"}
      </Link>
      <button type="button" onClick={clearCompare} aria-label="Clear the compare list"
        className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-elevated hover:text-fg">
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
