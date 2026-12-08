"use client";

import { CheckCircle2, Download, FileSpreadsheet, TriangleAlert, Upload } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api";
import { CSV_TEMPLATE, dealersApi } from "@/lib/dealers";
import type { DealerImportResult } from "@/lib/types";

const COLUMNS: [string, string][] = [
  ["make, model, year", "Required. e.g. Hyundai, Creta, 2021"],
  ["mileage", "Required. Kilometres driven: 32000 or 32,000"],
  ["fuel_type", "petrol, diesel, electric, hybrid, cng or lpg"],
  ["transmission", "manual, automatic or semi_automatic (AT, MT, AMT and CVT work too)"],
  ["body_type", "sedan, hatchback, suv, coupe, convertible, wagon, pickup, van or minivan"],
  ["condition", "new, excellent, good, fair or poor"],
  ["color, price", "Required. Price in rupees: 1450000 or ₹14,50,000"],
  ["title, location", "Optional. Defaults to “2021 Hyundai Creta” and your showroom city"],
  ["description, features", "Optional. Separate features with ; (Sunroof;Cruise control)"],
];

/** CSV bulk upload: check the file first, then create the cars that passed. */
export function DealerImport() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [check, setCheck] = useState<DealerImportResult | null>(null);
  const [done, setDone] = useState<DealerImportResult | null>(null);
  const [busy, setBusy] = useState<"check" | "import" | null>(null);

  const downloadTemplate = () => {
    const blob = new Blob([CSV_TEMPLATE + "\n"], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: "carvypaar-dealer-stock.csv" });
    a.click();
    URL.revokeObjectURL(url);
  };

  const pick = async (f: File | null) => {
    setFile(f);
    setCheck(null);
    setDone(null);
    if (!f) return;
    setBusy("check");
    try {
      setCheck(await dealersApi.importCsv(f, true));
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't read that file");
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
    } finally {
      setBusy(null);
    }
  };

  const runImport = async () => {
    if (!file) return;
    setBusy("import");
    try {
      const result = await dealersApi.importCsv(file, false);
      setDone(result);
      setCheck(null);
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      toast.success(`${result.created} car${result.created === 1 ? "" : "s"} added`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Upload failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-6">
        <div className="glass rounded-2xl p-6">
          <h2 className="font-display text-xl font-bold">Upload your stock</h2>
          <p className="mt-1 text-sm text-muted">
            Add up to 200 cars at once from a spreadsheet. Save it as CSV, choose it below, and we&apos;ll check every row before anything is created.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <input ref={inputRef} id="dealer-csv" type="file" accept=".csv,text/csv" className="sr-only"
              onChange={(e) => pick(e.target.files?.[0] ?? null)} />
            <Button onClick={() => inputRef.current?.click()} loading={busy === "check"}>
              <Upload className="h-4 w-4" aria-hidden /> Choose CSV file
            </Button>
            <Button variant="outline" onClick={downloadTemplate}>
              <Download className="h-4 w-4" aria-hidden /> Download template
            </Button>
          </div>
          {file && <p className="mt-3 flex items-center gap-2 text-sm"><FileSpreadsheet className="h-4 w-4 text-ink" aria-hidden /> {file.name}</p>}
        </div>

        {check && (
          <div className="glass space-y-4 rounded-2xl p-6" aria-live="polite">
            <p className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden />
              {check.created} car{check.created === 1 ? "" : "s"} ready to add
            </p>
            {check.errors.length > 0 && <RowErrors errors={check.errors} skipped />}
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="ghost" onClick={() => pick(null)}>Cancel</Button>
              <Button onClick={runImport} loading={busy === "import"} disabled={check.created === 0}>
                Add {check.created} car{check.created === 1 ? "" : "s"}
              </Button>
            </div>
          </div>
        )}

        {done && (
          <div className="glass space-y-3 rounded-2xl border-l-4 border-l-emerald-500 p-6" aria-live="polite">
            <p className="font-semibold">{done.created} car{done.created === 1 ? "" : "s"} added.</p>
            <p className="text-sm text-muted">
              Add photos from the <Link href="/dealer?tab=cars" className="font-semibold text-ink hover:underline">Cars</Link> tab: click “Add photos” on each car.
              Cars with photos get far more views.
            </p>
            {done.errors.length > 0 && <RowErrors errors={done.errors} skipped />}
          </div>
        )}
      </div>

      <aside className="glass h-fit rounded-2xl p-6">
        <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Columns</h3>
        <dl className="mt-4 space-y-3 text-sm">
          {COLUMNS.map(([name, help]) => (
            <div key={name}>
              <dt className="font-mono text-xs font-semibold text-ink">{name}</dt>
              <dd className="text-muted">{help}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs text-muted">Column names aren&apos;t case-sensitive. “Kms Driven”, “Fuel” and “Colour” are understood too.</p>
      </aside>
    </div>
  );
}

function RowErrors({ errors, skipped }: { errors: DealerImportResult["errors"]; skipped?: boolean }) {
  return (
    <div className="rounded-xl bg-amber-500/10 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-400">
        <TriangleAlert className="h-4 w-4" aria-hidden />
        {errors.length} row{errors.length === 1 ? "" : "s"} {skipped ? "will be skipped" : "had problems"}. Fix them and upload just those rows again.
      </p>
      <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto text-sm">
        {errors.map((e) => (
          <li key={e.row}><span className="font-semibold">Row {e.row}:</span> {e.message}</li>
        ))}
      </ul>
    </div>
  );
}
