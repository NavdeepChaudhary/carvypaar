/** The "compare" list: up to 3 car ids kept in this browser (localStorage), shared across tabs. */
import { useEffect, useState } from "react";

export const MAX_COMPARE = 3;
const KEY = "cv_compare";
const EVENT = "cv-compare-change";

export function readCompare(): number[] {
  if (typeof window === "undefined") return [];
  try {
    const ids = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(ids) ? ids.filter((n) => Number.isInteger(n) && n > 0).slice(0, MAX_COMPARE) : [];
  } catch {
    return [];
  }
}

function write(ids: number[]): void {
  window.localStorage.setItem(KEY, JSON.stringify(ids.slice(0, MAX_COMPARE)));
  window.dispatchEvent(new Event(EVENT));
}

/** Add or remove a car. Returns false when adding would go over the limit. */
export function toggleCompare(id: number): boolean {
  const ids = readCompare();
  if (ids.includes(id)) {
    write(ids.filter((x) => x !== id));
    return true;
  }
  if (ids.length >= MAX_COMPARE) return false;
  write([...ids, id]);
  return true;
}

export function removeFromCompare(id: number): void {
  write(readCompare().filter((x) => x !== id));
}

export function clearCompare(): void {
  write([]);
}

/** The current list, kept in sync with other components and other tabs. */
export function useCompare(): number[] {
  const [ids, setIds] = useState<number[]>([]);
  useEffect(() => {
    const sync = () => setIds(readCompare());
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return ids;
}
