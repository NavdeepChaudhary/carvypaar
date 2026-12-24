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
}

export const carPhotoApi = {
  status: () => apiFetch<{ enabled: boolean }>("/api/car-photo", { auth: false }),
  read: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return apiFetch<CarPhotoResult>("/api/car-photo", { method: "POST", body: form });
  },
};
