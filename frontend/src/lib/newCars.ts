import type { BodyType, FuelType, Transmission } from "./types";

/**
 * Cars on sale new in India, used to fill in the sell form.
 * Data: VariantWise (https://variantwise.com), CC BY 4.0, as of 13 December 2026. The licence asks
 * for a visible credit with a link wherever it is used: keep the one in VariantField.
 * AMT and iMT gearboxes are stored as semi-automatic, like the dealer CSV upload does.
 */
export interface NewCar {
  make: string;
  model: string;
  body: BodyType;
  /** [variant, fuel, gearbox, new price in rupees (ex-showroom Delhi)] */
  variants: [string, FuelType, Transmission, number][];
}

let loaded: Promise<NewCar[]> | null = null;

/** Loaded only when a sell form opens, so other pages don't carry it. */
export function loadNewCars(): Promise<NewCar[]> {
  loaded ??= import("./newCars.json").then((m) => m.default as unknown as NewCar[]);
  return loaded;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const MAKE_ALIASES: Record<string, string> = {
  maruti: "marutisuzuki", suzuki: "marutisuzuki", mercedes: "mercedesbenz", vw: "volkswagen", morrisgarages: "mg",
};
const makeKey = (s: string) => MAKE_ALIASES[norm(s)] ?? norm(s);

export function findNewCar(cars: NewCar[], make: string, model: string): NewCar | null {
  const mk = makeKey(make);
  const md = norm(model);
  if (!mk || !md) return null;
  return cars.find((c) => makeKey(c.make) === mk && norm(c.model) === md) ?? null;
}

/** Model names for the suggestions list: the ones already on the site plus today's new cars. */
export function modelNames(cars: NewCar[], make: string, known: string[]): string[] {
  const mk = makeKey(make);
  const seen = new Set(known.map(norm));
  return [...known, ...cars.filter((c) => mk && makeKey(c.make) === mk && !seen.has(norm(c.model))).map((c) => c.model)];
}

export function makeNames(cars: NewCar[], known: string[]): string[] {
  const seen = new Set(known.map(makeKey));
  return [...known, ...[...new Set(cars.map((c) => c.make))].filter((m) => !seen.has(makeKey(m)))];
}
