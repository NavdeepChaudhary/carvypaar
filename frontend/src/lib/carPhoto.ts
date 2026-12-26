import { apiFetch } from "./api";
import type { BodyType, FuelType } from "./types";

/** What the API could read from a photo; null = not visible. */
export interface CarPhotoResult {
  image_type: "car" | "rc" | "other";
  plate: string | null;
  make: string | null;
  model: string | null;
  color: string | null;
  body_type: BodyType | null;
  fuel_type: FuelType | null;
  year: number | null;
  /** The rest is only read from an RC. Dates are YYYY-MM-DD. */
  variant: string | null;
  registration_date: string | null;
  owner_number: number | null;
  engine_cc: number | null;
  seats: number | null;
  valid_until: string | null;
  /** Fields that were printed but hard to read. */
  unclear: string[];
}

const month = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const ORDINAL = ["", "First", "Second", "Third", "Fourth"];

/** RC details the form has no field for, worded for the listing's features. */
export function rcFeatures(r: CarPhotoResult): string[] {
  const n = r.owner_number;
  return [
    n ? (n < ORDINAL.length ? `${ORDINAL[n]} owner` : `${n}th owner`) : "",
    r.registration_date ? `Registered ${month(r.registration_date)}` : "",
    r.engine_cc ? `${r.engine_cc} cc engine` : "",
    r.seats ? `${r.seats} seats` : "",
    r.valid_until ? `RC valid until ${month(r.valid_until)}` : "",
  ].filter(Boolean);
}

export const carPhotoApi = {
  status: () => apiFetch<{ enabled: boolean }>("/api/car-photo", { auth: false }),
  read: (file: File, back?: File | null) => {
    const form = new FormData();
    form.append("file", file);
    if (back) form.append("back", back);
    return apiFetch<CarPhotoResult>("/api/car-photo", { method: "POST", body: form });
  },
};
