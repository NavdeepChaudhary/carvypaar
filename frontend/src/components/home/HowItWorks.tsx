"use client";

import { clsx } from "clsx";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Gauge, Gavel, Handshake, KeyRound, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { CarArt } from "./CarArt";

const STEPS = [
  { icon: Search, title: "Search", body: "Filter by make, budget, fuel and more." },
  { icon: Gauge, title: "Check the price", body: "Our AI says if it's a great deal, fair or overpriced." },
  { icon: Gavel, title: "Bid or offer", body: "Win a live auction or send the seller an offer." },
  { icon: Handshake, title: "Meet the seller", body: "Message in the app and inspect the car." },
  { icon: KeyRound, title: "Drive home", body: "Close the deal and enjoy the road." },
];
const LAST = STEPS.length - 1;

/** The five steps as stops on a road: scrolling drives the car from Search to Drive home. */
export function HowItWorks() {
  const ref = useRef<HTMLElement>(null);
  // Applied after mount: the server can't know the setting, and the first render must match it.
  const prefersReduced = useReducedMotion();
  const [reduce, setReduce] = useState(false);
  useEffect(() => setReduce(Boolean(prefersReduced)), [prefersReduced]);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 75%", "end 65%"] });
  const [reached, setReached] = useState(0);
  // Column centres sit at 10%, 30% ... 90% of the row.
  const left = useTransform(scrollYProgress, (p) => `${10 + p * 80}%`);
  const spin = useTransform(scrollYProgress, (p) => p * -2400);
  useMotionValueEvent(scrollYProgress, "change", (p) => setReached(Math.floor(p * LAST + 0.08)));

  const current = reduce ? LAST : reached;

  return (
    <section ref={ref} className="container-page pt-24" aria-labelledby="how-heading">
      <h2 id="how-heading" className="section-title">How it works</h2>

      <div className="relative mt-4 hidden h-24 lg:block" aria-hidden>
        <div className="absolute inset-x-0 bottom-0 h-5 rounded-full bg-navy dark:bg-elevated" />
        <div className="absolute inset-x-6 bottom-[9px] border-t-2 border-dashed border-white/35" />
        <motion.div className="absolute bottom-[7px] w-40 -translate-x-1/2" style={{ left: reduce ? "90%" : left }}>
          <CarArt type="sedan" spin={spin} className="w-full -scale-x-100" />
        </motion.div>
      </div>

      <ol className="relative mt-8 grid gap-8 lg:grid-cols-5 lg:gap-6">
        <span aria-hidden className="absolute bottom-6 left-6 top-6 w-1 -translate-x-1/2 overflow-hidden rounded-full bg-line lg:hidden">
          <motion.span className="block h-full origin-top bg-accent" style={{ scaleY: reduce ? 1 : scrollYProgress }} />
        </span>
        {STEPS.map(({ icon: Icon, title, body }, i) => (
          <li key={title} className="relative flex gap-4 lg:flex-col lg:items-center lg:text-center">
            <span
              className={clsx(
                "grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 transition-colors duration-300",
                i <= current ? "border-accent bg-accent text-on-accent" : "border-line bg-surface text-muted",
              )}
            >
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h3 className="font-display text-lg font-bold">{i + 1}. {title}</h3>
              <p className="mt-1 max-w-[16rem] text-sm text-muted">{body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
