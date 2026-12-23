"use client";

import { animate, useInView, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";

const point = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(150 + r * Math.cos(a)).toFixed(1)} ${(150 + r * Math.sin(a)).toFixed(1)}`;
};
const zone = (from: number, to: number) => `M${point(from, 118)}A118 118 0 0 1 ${point(to, 118)}`;

const ZONES = [
  { d: zone(-88, -32), color: "#16a34a", label: "Great deal", at: -60, anchor: "end" },
  { d: zone(-28, 28), color: "#ffc107", label: "Fair", at: 0, anchor: "middle" },
  { d: zone(32, 88), color: "#d9432f", label: "Overpriced", at: 60, anchor: "start" },
] as const;

const PARK = -88;
const REST = -55;
/** Ignition-style needle sweep: up to the far end, then a damped fall to rest. */
const sweep = (t: number) => {
  if (t < 0.45) return PARK + (80 - PARK) * (1 - (1 - t / 0.45) ** 3);
  const u = (t - 0.45) / 0.55;
  return REST + (80 - REST) * Math.exp(-5 * u) * Math.cos(5 * u) * (1 - u ** 4);
};

/** Illustration for the price-check banner: the needle sweeps the scale and settles on "Great deal". */
export function DealGauge({ className }: { className?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const needle = useRef<SVGPathElement>(null);
  const inView = useInView(svg, { once: true, amount: 0.7 });
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!inView) return;
    // SVG attribute rather than CSS, so it always pivots on the hub.
    const controls = animate(0, 1, {
      duration: reduce ? 0 : 2,
      ease: "linear",
      onUpdate: (t) => needle.current?.setAttribute("transform", `rotate(${sweep(t)} 150 150)`),
    });
    return () => controls.stop();
  }, [inView, reduce]);

  return (
    <svg ref={svg} viewBox="-52 -14 404 182" className={className} aria-hidden focusable="false">
      {ZONES.map((z) => <path key={z.label} d={z.d} fill="none" stroke={z.color} strokeWidth="26" />)}
      {ZONES.map((z) => {
        const [x, y] = point(z.at, 140).split(" ");
        return <text key={z.label} x={x} y={y} textAnchor={z.anchor} className="fill-fg text-[13px] font-semibold">{z.label}</text>;
      })}
      <path ref={needle} d="M145 150L150 48L155 150Z" transform={`rotate(${PARK} 150 150)`} className="fill-fg" />
      <circle cx="150" cy="150" r="13" className="fill-fg" />
      <circle cx="150" cy="150" r="5" fill="#ffc107" />
    </svg>
  );
}
