"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export interface GuideRow {
  make: string;
  model: string;
  cars: number;
  price: number;
  low: number;
  high: number;
  year: number;
  /** [model year, cars, typical price], only for years with 3 or more cars. */
  years: number[][];
}

const SORTS = {
  cars: { label: "Most listed", by: (a: GuideRow, b: GuideRow) => b.cars - a.cars },
  low: { label: "Price: low to high", by: (a: GuideRow, b: GuideRow) => a.price - b.price },
  high: { label: "Price: high to low", by: (a: GuideRow, b: GuideRow) => b.price - a.price },
};
type Sort = keyof typeof SORTS;

const lakh = (n: number) => `₹${(n / 100_000).toFixed(2)} lakh`;
const FIELD = "h-11 w-full rounded-xl border border-line bg-surface px-3 text-base text-fg";

export function PriceGuide({ cars }: { cars: GuideRow[] }) {
  const [q, setQ] = useState("");
  const [make, setMake] = useState("");
  const [year, setYear] = useState(0); // 0 = all years
  const [sort, setSort] = useState<Sort>("cars");
  const makes = useMemo(() => [...new Set(cars.map((c) => c.make))].sort(), [cars]);
  const years = useMemo(() => [...new Set(cars.flatMap((c) => c.years.map(([y]) => y)))].sort((a, b) => b - a), [cars]);
  const rows = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return cars
      .filter((c) => (!make || c.make === make) && words.every((w) => `${c.make} ${c.model}`.toLowerCase().includes(w)))
      .flatMap((c) => {
        if (!year) return [c];
        const match = c.years.find(([y]) => y === year);
        return match ? [{ ...c, cars: match[1], price: match[2] }] : []; // that year's own figures
      })
      .sort(SORTS[sort].by);
  }, [cars, q, make, year, sort]);

  return (
    <>
      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm font-semibold">
          Search
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Swift, Creta, City" className={`mt-1 ${FIELD}`} />
        </label>
        <label className="text-sm font-semibold">
          Make
          <select value={make} onChange={(e) => setMake(e.target.value)} className={`mt-1 ${FIELD}`}>
            <option value="">All makes</option>
            {makes.map((m) => <option key={m}>{m}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Model year
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} className={`mt-1 ${FIELD}`}>
            <option value={0}>All years</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Sort by
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={`mt-1 ${FIELD}`}>
            {Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </select>
        </label>
      </div>
      <p role="status" className="mt-4 text-sm text-muted">{rows.length} {rows.length === 1 ? "model" : "models"}</p>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((c) => (
          <li key={`${c.make} ${c.model}`} className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="font-bold">{year ? `${year} ` : ""}{c.make} {c.model}</h2>
            <p className="mt-2 font-display text-2xl font-bold">{lakh(c.price)}</p>
            {year ? (
              <p className="mt-1 text-sm text-muted">Based on {c.cars} cars from {year}</p>
            ) : (
              <>
                <p className="mt-1 text-sm text-muted">Usual range {lakh(c.low)} to {lakh(c.high)}</p>
                <p className="text-sm text-muted">Based on {c.cars} cars, typically from {c.year}</p>
                {c.years.length > 1 && (
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer py-1 font-semibold">Price by year</summary>
                    <ul className="mt-1 space-y-1">
                      {[...c.years].reverse().map(([y, n, p]) => (
                        <li key={y} className="flex justify-between gap-3">
                          <span>{y} <span className="text-muted">({n} cars)</span></span>
                          <span className="font-semibold">{lakh(p)}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
            <Link
              href={`/cars?q=${encodeURIComponent(c.model)}`}
              className="mt-3 inline-block text-sm font-semibold text-ink underline underline-offset-2"
            >
              See {c.model} cars for sale
            </Link>
          </li>
        ))}
      </ul>
      {rows.length === 0 && <p className="mt-6 text-muted">No model matches. Try a shorter name or another year.</p>}
    </>
  );
}
