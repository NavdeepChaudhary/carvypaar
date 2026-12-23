"use client";

import { AnimatePresence, motion, useMotionValue, useTransform } from "framer-motion";
import { useId } from "react";

import { CarArt, lampPosition, type DrawnBody } from "./CarArt";

/** Degrees a wheel turns per pixel travelled, so the tyres roll instead of sliding. */
const DEG_PER_PX = 1.6;

function DrivingCar({ type }: { type: DrawnBody }) {
  const x = useMotionValue(1100);
  const spin = useTransform(x, (v) => v * DEG_PER_PX);
  const id = useId();
  const lamp = lampPosition(type);

  return (
    <motion.div
      className="absolute inset-x-0 bottom-0"
      style={{ x }}
      initial={{ x: 1100 }}
      animate={{ x: 0, transition: { duration: 1.3, ease: [0.16, 0.84, 0.3, 1] } }}
      exit={{ x: -2200, transition: { duration: 0.9, ease: [0.6, 0, 0.9, 0.5] } }}
    >
      {/* Headlight beam: two flicks, then on. */}
      <motion.svg
        viewBox="0 0 1000 310"
        overflow="visible"
        aria-hidden
        className="pointer-events-none absolute inset-0 w-full"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0.9, 0.1, 1], transition: { delay: 1, duration: 0.5, times: [0, 0.2, 0.45, 1] } }}
      >
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={lamp.x} y1="0" x2={lamp.x - 1300} y2="0">
            <stop offset="0" stopColor="#fff3c4" stopOpacity="0.14" />
            <stop offset="0.35" stopColor="#ffe9a0" stopOpacity="0.045" />
            <stop offset="1" stopColor="#ffe9a0" stopOpacity="0" />
          </linearGradient>
          <radialGradient id={`${id}f`}>
            <stop offset="0" stopColor="#fffbe6" />
            <stop offset="1" stopColor="#ffe9a0" stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* Nested cones, so the edge of the light falls off softly. */}
        {[920, 860, 800, 740, 680, 620].map((rise) => (
          <path key={rise} d={`M${lamp.x + 14} ${lamp.y - 4}L${lamp.x - 1300} ${lamp.y - rise}V300H${lamp.x - 180 - (920 - rise) / 2}Z`} fill={`url(#${id})`} />
        ))}
        <circle cx={lamp.x + 18} cy={lamp.y} r="54" fill={`url(#${id}f)`} opacity="0.9" />
      </motion.svg>
      {/* The body dips at the nose as it brakes, then settles. */}
      <motion.div
        style={{ transformOrigin: "50% 95%" }}
        animate={{ rotate: [0.8, 0.8, -0.9, 0.3, 0] }}
        transition={{ duration: 1.8, times: [0, 0.3, 0.62, 0.82, 1] }}
      >
        <CarArt type={type} spin={spin} className="relative w-full" />
      </motion.div>
    </motion.div>
  );
}

/** The hero's car. Changing `type` drives the current one off and the next one in. */
export function HeroCar({ type }: { type: DrawnBody }) {
  return (
    <div className="relative aspect-[1000/310] w-full" aria-hidden>
      <AnimatePresence>
        <DrivingCar key={type} type={type} />
      </AnimatePresence>
    </div>
  );
}
