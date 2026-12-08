import { describe, expect, it } from "vitest";

import { emi } from "@/components/cars/EmiCalculator";

import { phoneDigits, whatsappLink } from "./testDrives";

describe("emi", () => {
  it("matches the standard formula", () => {
    // ₹8,00,000 at 9.5% for 5 years ≈ ₹16,801 a month.
    expect(Math.round(emi(800000, 9.5, 60))).toBe(16801);
  });
  it("handles zero interest and empty loans", () => {
    expect(emi(120000, 0, 12)).toBe(10000);
    expect(emi(0, 9, 60)).toBe(0);
  });
});

describe("phoneDigits", () => {
  it("adds India's country code to 10-digit numbers", () => {
    expect(phoneDigits("98765 43210")).toBe("919876543210");
    expect(phoneDigits("09876543210")).toBe("919876543210");
    expect(phoneDigits("+91 98765-43210")).toBe("919876543210");
  });
  it("builds a wa.me link with the message", () => {
    expect(whatsappLink("+91 98765 43210", "Hi there")).toBe("https://wa.me/919876543210?text=Hi%20there");
  });
});
