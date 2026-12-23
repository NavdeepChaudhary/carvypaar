/**
 * Search landing pages: /used-cars/mohali, /used-cars/suv ... Each has its own advice and shows
 * the real cars for sale. Pages without cars stay out of search results (see the page's metadata),
 * because search engines treat empty, near-identical pages as spam. To add a city, add an entry.
 */
import type { BodyType } from "./types";

export interface Landing {
  slug: string;
  kind: "city" | "body";
  /** Used in "Used cars in Mohali" / "Used SUVs". */
  name: string;
  filter: { location: string } | { body_type: BodyType };
  intro: string;
  tips: { title: string; body: string }[];
}

export const LANDINGS: Landing[] = [
  {
    slug: "mohali",
    kind: "city",
    name: "Mohali",
    filter: { location: "Mohali" },
    intro:
      "Browse used cars for sale in Mohali (SAS Nagar), listed by owners and local dealers. Each car is reviewed before it goes live, and gets an AI price check so you can see if the price is fair.",
    tips: [
      {
        title: "Look at the number plate",
        body: "Cars registered in Mohali start with PB 65. You'll also see Chandigarh (CH) and Haryana (HR) cars for sale nearby. For those, ask the seller about the No Objection Certificate you need to move the registration to Punjab.",
      },
      {
        title: "Count the cost of moving a registration",
        body: "Road tax is charged by each state, so a cheaper car from outside Punjab can cost more once it is re-registered. Check the amount with the Mohali RTO before you agree a price.",
      },
    ],
  },
  {
    slug: "chandigarh",
    kind: "city",
    name: "Chandigarh",
    filter: { location: "Chandigarh" },
    intro:
      "Browse used cars for sale in Chandigarh from owners and dealers. Compare the asking price with our AI estimate, message the seller, and see the car before you pay.",
    tips: [
      {
        title: "CH, PB or HR?",
        body: "Chandigarh is a Union Territory with its own registration (CH 01 onwards). A Punjab or Haryana car has to be moved to Chandigarh if you will keep and use it here, which needs a No Objection Certificate from its current RTO.",
      },
      {
        title: "Meet somewhere easy to check the car",
        body: "Meet in daylight at a public place, and take a test drive that includes slow traffic and a faster road. Bring someone who knows cars, or ask your own mechanic to look at it.",
      },
    ],
  },
  {
    slug: "panchkula",
    kind: "city",
    name: "Panchkula",
    filter: { location: "Panchkula" },
    intro:
      "Browse used cars for sale in Panchkula. Filter by budget and fuel, check the AI price estimate, and contact the seller directly.",
    tips: [
      {
        title: "Haryana registration",
        body: "Panchkula cars usually carry HR 03 plates. If you live in Mohali or Chandigarh, you will have to move the registration to your own state or territory after buying.",
      },
      {
        title: "Check the age of a diesel",
        body: "Older diesel and petrol cars face extra limits in Delhi-NCR, which includes several Haryana districts. If you drive there often, check the current rules for the car's age first.",
      },
    ],
  },
  {
    slug: "hatchback",
    kind: "body",
    name: "hatchbacks",
    filter: { body_type: "hatchback" },
    intro: "Used hatchbacks for sale: small, easy to park and cheap to run. A sensible first car, and usually the easiest to sell again.",
    tips: [
      { title: "Check the clutch", body: "City cars spend their life in traffic. A high biting point, or revs that rise without the car speeding up, means a new clutch soon." },
      { title: "Look at the wheels and tyres", body: "Kerb marks and uneven tyre wear are common on small city cars, and can point to alignment or suspension work." },
    ],
  },
  {
    slug: "sedan",
    kind: "body",
    name: "sedans",
    filter: { body_type: "sedan" },
    intro: "Used sedans for sale, with a proper boot and a calmer ride on long drives. They often cost less used than an SUV of the same age.",
    tips: [
      { title: "Check the underside", body: "Sedans sit lower, so look for scrapes from speed breakers under the bumper, engine guard and exhaust." },
      { title: "Compare highway and city use", body: "A higher odometer reading from highway driving can be easier on a car than fewer kilometres in traffic. Service records show which it was." },
    ],
  },
  {
    slug: "suv",
    kind: "body",
    name: "SUVs",
    filter: { body_type: "suv" },
    intro: "Used SUVs for sale, from compact models to seven-seaters. Every fixed-price car shows how its price compares with our AI estimate.",
    tips: [
      { title: "Test four-wheel drive", body: "If the SUV has 4x4, engage it during the test drive and listen for noises. Repairs to it can be expensive." },
      { title: "Budget for tyres", body: "SUV tyres cost more than those on small cars. Check the tread and age on all of them, and use worn ones to negotiate." },
    ],
  },
];

export const CITY_LANDINGS = LANDINGS.filter((l) => l.kind === "city");
export const BODY_LANDINGS = LANDINGS.filter((l) => l.kind === "body");

export const findLanding = (slug: string) => LANDINGS.find((l) => l.slug === slug);
export const landingPath = (l: Landing) => `/used-cars/${l.slug}`;
export const landingTitle = (l: Landing) => (l.kind === "city" ? `Used cars in ${l.name}` : `Used ${l.name} for sale`);
/** The same cars on the browse page, where people can filter further. */
export const landingBrowseHref = (l: Landing) => `/cars?${new URLSearchParams(l.filter as Record<string, string>)}`;
