"use client";

import { Calculator } from "lucide-react";
import { useId, useState } from "react";

import { formatPrice } from "@/lib/format";

/** Monthly instalment for a loan of `principal` at `annualRate`% over `months`. */
export function emi(principal: number, annualRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const r = annualRate / 12 / 100;
  if (r === 0) return principal / months;
  const f = Math.pow(1 + r, months);
  return (principal * r * f) / (f - 1);
}

function Slider({ label, value, display, min, max, step, onChange }: {
  label: string; value: number; display: string; min: number; max: number; step: number; onChange: (v: number) => void;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <label htmlFor={id} className="text-muted">{label}</label>
        <span className="font-semibold tabular-nums">{display}</span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 w-full accent-accent" aria-valuetext={display} />
    </div>
  );
}

/** "What would this cost per month?" Down payment, interest and tenure sliders. */
export function EmiCalculator({ price }: { price: number }) {
  const [downPct, setDownPct] = useState(20);
  const [rate, setRate] = useState(9.5);
  const [years, setYears] = useState(5);

  const down = Math.round((price * downPct) / 100);
  const loan = Math.max(price - down, 0);
  const months = years * 12;
  const monthly = emi(loan, rate, months);
  const totalInterest = Math.max(monthly * months - loan, 0);

  return (
    <section className="glass rounded-2xl p-6" aria-labelledby="emi-title">
      <h2 id="emi-title" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted">
        <Calculator className="h-4 w-4" aria-hidden /> EMI calculator
      </h2>
      <p className="mt-3 font-display text-3xl font-extrabold text-ink tabular-nums" aria-live="polite">
        {formatPrice(Math.round(monthly))}<span className="text-base font-semibold text-muted"> / month</span>
      </p>
      <p className="text-xs text-muted">for {years} year{years === 1 ? "" : "s"} at {rate}% interest</p>

      <div className="mt-5 space-y-4">
        <Slider label="Down payment" value={downPct} min={0} max={90} step={5} onChange={setDownPct}
          display={`${formatPrice(down)} (${downPct}%)`} />
        <Slider label="Interest rate" value={rate} min={7} max={20} step={0.25} onChange={setRate} display={`${rate}% a year`} />
        <Slider label="Loan tenure" value={years} min={1} max={7} step={1} onChange={setYears} display={`${years} year${years === 1 ? "" : "s"}`} />
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-elevated/60 p-4 text-sm">
        <div><dt className="text-xs text-muted">Loan amount</dt><dd className="font-semibold tabular-nums">{formatPrice(loan)}</dd></div>
        <div><dt className="text-xs text-muted">Total interest</dt><dd className="font-semibold tabular-nums">{formatPrice(Math.round(totalInterest))}</dd></div>
      </dl>
      <p className="mt-3 text-[11px] text-muted">An estimate only. Your bank or lender decides the actual rate and EMI.</p>
    </section>
  );
}
