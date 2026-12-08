"use client";

import { useState } from "react";
import { toast } from "sonner";

import { PhotoDropzone } from "@/components/cars/PhotoDropzone";
import { partitionFiles } from "@/components/cars/photos";
import { Modal } from "@/components/ui/Modal";
import { ApiError } from "@/lib/api";
import { MAX_PHOTOS } from "@/lib/constants";
import { listingsApi } from "@/lib/listings";
import type { ListingCard } from "@/lib/types";

/** Drop photos straight onto a car from the dealer's Cars table (no need to open the edit page). */
export function QuickPhotosModal({ car, onClose, onUploaded }: {
  car: ListingCard | null;
  onClose: () => void;
  onUploaded: (carId: number, count: number, cover: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const remaining = car ? MAX_PHOTOS - car.image_count : 0;

  const upload = async (files: File[]) => {
    if (!car) return;
    const { ok, errors } = partitionFiles(files, remaining);
    errors.forEach((e) => toast.error(e));
    if (!ok.length) return;
    setBusy(true);
    try {
      const images = await listingsApi.uploadImages(car.id, ok);
      onUploaded(car.id, images.length, images[0]?.url ?? null);
      toast.success(`${ok.length} photo${ok.length === 1 ? "" : "s"} added`);
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={!!car} onClose={onClose} title="Add photos"
      description={car ? <>{car.title}: {car.image_count} of {MAX_PHOTOS} photos. The first photo becomes the cover.</> : undefined}>
      {car && remaining > 0 ? (
        <PhotoDropzone onFiles={upload} disabled={busy} remaining={remaining} />
      ) : (
        <p className="text-sm text-muted">This car already has {MAX_PHOTOS} photos. Remove some from its edit page first.</p>
      )}
      {busy && <p className="mt-3 text-sm text-muted" aria-live="polite">Uploading…</p>}
    </Modal>
  );
}
