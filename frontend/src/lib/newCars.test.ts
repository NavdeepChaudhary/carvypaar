import { describe, expect, it } from "vitest";

import { BODY_OPTIONS, FUEL_OPTIONS, TRANSMISSION_OPTIONS } from "./constants";
import { findNewCar, loadNewCars, makeNames, modelNames } from "./newCars";

describe("new car catalogue", () => {
  it("uses only values the listing form accepts", async () => {
    const cars = await loadNewCars();
    const ok = (options: { value: string }[]) => new Set(options.map((o) => o.value));
    const [body, fuel, gear] = [ok(BODY_OPTIONS), ok(FUEL_OPTIONS), ok(TRANSMISSION_OPTIONS)];
    expect(cars.length).toBeGreaterThan(200);
    for (const c of cars) {
      expect(body.has(c.body), `${c.model} ${c.body}`).toBe(true);
      expect(new Set(c.variants.map((v) => v[0])).size).toBe(c.variants.length); // the name identifies a variant
      for (const [name, f, g, price] of c.variants) {
        expect(fuel.has(f) && gear.has(g), `${c.model} ${name}`).toBe(true);
        expect(price).toBeGreaterThan(200_000);
      }
    }
  });

  it("finds a car however the make and model are typed", async () => {
    const cars = await loadNewCars();
    expect(findNewCar(cars, " maruti ", "SWIFT")?.make).toBe("Maruti Suzuki");
    expect(findNewCar(cars, "Hyundai", "creta")?.body).toBe("suv");
    expect(findNewCar(cars, "Hyundai", "Swift")).toBeNull();
    expect(findNewCar(cars, "", "")).toBeNull();
  });

  it("adds to the site's own suggestions without repeating them", async () => {
    const cars = await loadNewCars();
    const models = modelNames(cars, "Maruti Suzuki", ["swift", "Zen"]);
    expect(models.slice(0, 2)).toEqual(["swift", "Zen"]);
    expect(models.filter((m) => m.toLowerCase() === "swift")).toHaveLength(1);
    expect(makeNames(cars, ["Maruti"]).filter((m) => m.startsWith("Maruti"))).toEqual(["Maruti"]);
  });
});
