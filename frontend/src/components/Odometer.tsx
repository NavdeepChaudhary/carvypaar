"use client";

import { motion, useInView } from "framer-motion";
import { useRef } from "react";

const DIGITS = "0123456789".split("");

/** A number shown on rolling odometer drums; they spin up when scrolled into view. */
export function Odometer({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const text = value.toLocaleString("en-IN");

  return (
    <span ref={ref} className="inline-flex items-end gap-0.5">
      <span className="sr-only">{text}</span>
      {text.split("").map((ch, i) => {
        const place = text.length - i; // keyed from the right, so units stay units if it grows
        if (!/\d/.test(ch)) return <span key={place} aria-hidden>{ch}</span>;
        return (
          <span key={place} aria-hidden className="block h-[1.35em] w-[0.86em] overflow-hidden rounded-[0.14em] bg-navy text-center leading-[1.35] text-white">
            <motion.span
              className="block"
              initial={{ y: "0%" }}
              animate={{ y: inView ? `-${Number(ch) * 10}%` : "0%" }}
              transition={{ duration: 1.1 + i * 0.18, ease: [0.2, 0.9, 0.25, 1] }}
            >
              {DIGITS.map((d) => <span key={d} className="block h-[1.35em]">{d}</span>)}
            </motion.span>
          </span>
        );
      })}
    </span>
  );
}
