import { describe, expect, it } from "vitest";

import { cleanPlate, readPlate } from "./rto";

describe("readPlate", () => {
  it("reads the RTO however the number is typed", () => {
    for (const s of ["PB65AB1234", "pb 65 ab 1234", "PB-65-AB-1234", "PB65", "PB65A"]) {
      expect(readPlate(s)).toEqual({ code: "PB-65", state: "Punjab", city: "Mohali" });
    }
    expect(cleanPlate(" pb-65 ab.1234 ")).toBe("PB65AB1234");
  });

  it("handles one-digit offices", () => {
    expect(readPlate("DL3CAB1234")).toEqual({ code: "DL-03", state: "Delhi", city: "Delhi" });
    expect(readPlate("CH1AB1234")?.city).toBe("Chandigarh");
    expect(readPlate("PB6")).toBeNull(); // still typing: could become PB65
  });

  it("gives only the state when the office is state-wide or unknown", () => {
    expect(readPlate("PB01A1234")).toEqual({ code: "PB-01", state: "Punjab", city: null });
    expect(readPlate("KL07AB1234")).toEqual({ code: "KL-07", state: "Kerala", city: null });
  });

  it("recognises BH-series numbers, which have no RTO city", () => {
    expect(readPlate("22 BH 1234 AA")).toMatchObject({ code: "BH", city: null });
  });

  it("ignores anything else", () => {
    for (const s of ["", "P", "PB", "XX65AB1234", "PB00AB1234", "PB65AB12345", "hello", "1234"]) expect(readPlate(s)).toBeNull();
  });
});
