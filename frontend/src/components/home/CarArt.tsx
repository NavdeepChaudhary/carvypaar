"use client";

import { useMotionValueEvent, useMotionValue, type MotionValue } from "framer-motion";
import { useId, useRef } from "react";

import type { BodyType } from "@/lib/types";

/** Body types that have their own drawing (the rest of BODY_OPTIONS don't change the hero car). */
export type DrawnBody = Extract<BodyType, "hatchback" | "sedan" | "suv" | "coupe" | "convertible">;

interface Drawing {
  paint: string;
  body: string;
  glass: string[];
  /** Panel gaps: door shuts and the shoulder line. */
  lines: string[];
  wheels: { x: [number, number]; y: number; r: number };
  /** Front lamp and rear lamp, as [x, y]. */
  lamp: [number, number];
  tail: [number, number];
  handles: [number, number][];
}

/** Side views on a 1000 x 310 canvas, nose to the left, tyres touching y = 300. */
const DRAWINGS: Record<DrawnBody, Drawing> = {
  sedan: {
    paint: "#ffc107",
    body: "M66 250C58 230 58 205 70 188C90 172 150 160 225 152C270 147 310 144 335 142C385 108 430 82 480 76C550 68 640 70 690 84C735 98 775 124 805 142C850 144 900 148 922 156C936 172 940 205 936 240C934 256 926 262 910 262L827.4 262A64 64 0 1 0 702.6 262L287.4 262A64 64 0 1 0 162.6 262L90 262C76 262 70 260 66 250Z",
    glass: ["M366 142C407 112 442 94 488 89L556 85L556 142Z", "M572 84C638 82 676 90 706 104C730 116 748 128 764 142L572 142Z"],
    lines: ["M346 150C340 190 344 232 352 258", "M564 148L564 258", "M704 150C712 176 706 196 694 214", "M120 184C300 172 700 170 926 184"],
    wheels: { x: [225, 765], y: 248, r: 52 },
    lamp: [72, 192],
    tail: [918, 176],
    handles: [[508, 166], [656, 166]],
  },
  hatchback: {
    paint: "#f2f4f8",
    body: "M112 250C104 228 106 200 118 184C140 166 200 154 262 146L330 138C380 96 420 68 480 62C570 54 690 56 770 70C815 84 850 120 866 152C880 168 886 205 882 242C880 258 872 262 858 262L807.4 262A64 64 0 1 0 682.6 262L307.4 262A64 64 0 1 0 182.6 262L134 262C120 262 116 260 112 250Z",
    glass: ["M356 140C398 102 432 82 486 77L556 74L556 140Z", "M572 73C650 71 712 74 752 86C784 98 806 120 820 142L572 140Z"],
    lines: ["M340 148C336 188 340 230 348 258", "M564 146L564 258", "M700 148C708 172 700 192 676 212", "M160 182C340 168 700 168 872 182"],
    wheels: { x: [245, 745], y: 248, r: 52 },
    lamp: [120, 188],
    tail: [858, 168],
    handles: [[508, 164], [650, 164]],
  },
  suv: {
    paint: "#6f9be0",
    body: "M72 236C66 210 68 168 82 152C100 138 170 130 290 124C330 88 360 56 400 44C520 32 740 32 850 44C880 60 905 100 915 130C928 150 934 200 930 232C928 246 920 250 906 250L841.3 250A72 72 0 1 0 698.7 250L301.3 250A72 72 0 1 0 158.7 250L92 250C78 250 74 246 72 236Z",
    glass: ["M318 126C352 92 378 67 412 59L514 55L514 126Z", "M530 54L688 53L688 126L530 126Z", "M704 53L832 58C854 76 868 102 876 126L704 126Z"],
    lines: ["M312 134C306 180 310 224 318 246", "M522 132L522 246", "M696 132C698 152 692 164 684 174", "M110 162C320 150 700 150 922 162", "M430 31L820 29"],
    wheels: { x: [230, 770], y: 240, r: 60 },
    lamp: [84, 164],
    tail: [912, 154],
    handles: [[466, 148], [642, 148]],
  },
  coupe: {
    paint: "#d9432f",
    body: "M56 248C46 232 50 208 66 196C100 176 190 160 300 152L380 146C430 112 480 92 540 88C640 84 730 106 820 140C870 144 915 150 934 162C948 182 946 220 938 244C934 258 926 262 910 262L844 262A66 66 0 1 0 716 262L284 262A66 66 0 1 0 156 262L84 262C68 262 60 258 56 248Z",
    glass: ["M412 147C454 119 496 104 546 101L614 101L626 147Z", "M632 102C684 107 732 123 772 144L644 147Z"],
    lines: ["M392 154C384 194 390 234 400 258", "M640 154C652 190 644 230 628 258", "M110 192C320 172 720 170 940 188"],
    wheels: { x: [220, 780], y: 246, r: 54 },
    lamp: [70, 202],
    tail: [930, 180],
    handles: [[588, 168]],
  },
  convertible: {
    paint: "#efe3c4",
    body: "M60 248C50 230 54 206 70 194C104 174 190 160 300 152L392 148L700 150C720 140 750 138 790 142C860 146 915 152 932 164C946 184 944 220 936 244C932 258 924 262 908 262L844 262A66 66 0 1 0 716 262L284 262A66 66 0 1 0 156 262L86 262C70 262 64 258 60 248Z",
    glass: ["M396 149L466 97L474 97L482 149Z"],
    lines: ["M400 156C392 194 396 234 406 258", "M640 156C650 190 644 230 630 258", "M110 190C320 172 720 170 938 188"],
    wheels: { x: [220, 780], y: 246, r: 54 },
    lamp: [74, 200],
    tail: [928, 180],
    handles: [[588, 170]],
  },
};

function Wheel({ x, y, r, spin }: { x: number; y: number; r: number; spin?: MotionValue<number> }) {
  // Written as an SVG attribute: it always turns about the hub, unlike a CSS transform-origin.
  const spokes = useRef<SVGGElement>(null);
  const still = useMotionValue(0);
  useMotionValueEvent(spin ?? still, "change", (deg) => spokes.current?.setAttribute("transform", `rotate(${deg.toFixed(1)})`));
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill="#10141f" />
      <circle r={r * 0.7} fill="#c9d0dc" />
      <circle r={r * 0.62} fill="#2a3245" />
      <g ref={spokes}>
        {[0, 72, 144, 216, 288].map((a) => (
          <path key={a} d={`M${-r * 0.09} 0L${-r * 0.13} ${-r * 0.66}L${r * 0.13} ${-r * 0.66}L${r * 0.09} 0Z`} fill="#dfe4ec" transform={`rotate(${a})`} />
        ))}
      </g>
      <circle r={r * 0.15} fill="#8a94a8" />
    </g>
  );
}

/** Original side-view car drawing. Decorative: always hidden from screen readers. */
export function CarArt({ type, spin, className }: { type: DrawnBody; spin?: MotionValue<number>; className?: string }) {
  const id = useId();
  const d = DRAWINGS[type];
  const { x, y, r } = d.wheels;
  return (
    <svg viewBox="0 0 1000 310" className={className} aria-hidden focusable="false" overflow="visible">
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
          <stop offset="0.42" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.6" stopColor="#0b1630" stopOpacity="0.06" />
          <stop offset="1" stopColor="#0b1630" stopOpacity="0.55" />
        </linearGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5d7096" />
          <stop offset="1" stopColor="#1a2745" />
        </linearGradient>
      </defs>
      <ellipse cx="500" cy="301" rx="440" ry="7" fill="#000" opacity="0.4" />
      {/* Dark wheel wells show through the arches. */}
      {x.map((cx) => <circle key={cx} cx={cx} cy={y - 2} r={r + 10} fill="#060b18" />)}
      {type === "convertible" && (
        <g fill="#7a3b22">
          <path d="M546 152C540 124 548 106 564 104C582 104 590 124 588 152Z" />
          <path d="M646 152C640 126 648 110 663 108C680 108 688 126 686 152Z" />
        </g>
      )}
      <path d={d.body} fill={d.paint} />
      <path d={d.body} fill={`url(#${id}s)`} />
      {d.glass.map((g) => <path key={g} d={g} fill={`url(#${id}g)`} />)}
      <g fill="none" stroke="#0b1630" strokeOpacity="0.38" strokeWidth="2.5" strokeLinecap="round">
        {d.lines.map((l) => <path key={l} d={l} />)}
        {d.handles.map(([hx, hy]) => <path key={hx} d={`M${hx} ${hy}h32`} strokeWidth="6" strokeOpacity="0.5" />)}
      </g>
      <path d={`M${d.lamp[0]} ${d.lamp[1]}l62 -13c2 12 -10 22 -28 24l-38 3z`} fill="#fffbe6" />
      <path d={`M${d.tail[0]} ${d.tail[1]}l-46 -6c0 12 10 18 24 19l25 1z`} fill="#ff4b3a" />
      {x.map((cx) => <Wheel key={cx} x={cx} y={y} r={r} spin={spin} />)}
    </svg>
  );
}

/** Where each car's headlight sits on the 1000 x 310 canvas (the beam starts there). */
export function lampPosition(type: DrawnBody) {
  const [x, y] = DRAWINGS[type].lamp;
  return { x, y };
}
