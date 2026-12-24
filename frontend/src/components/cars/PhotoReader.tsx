"use client";

import { Camera } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api";
import { carPhotoApi, type CarPhotoResult } from "@/lib/carPhoto";

/**
 * "Fill from a photo": reads the number plate, make, model and more from a photo of the car or
 * its RC. `onRead` fills in the form and returns the names of the fields it filled.
 * Hidden unless the API has it switched on.
 */
export function PhotoReader({ onRead }: { onRead: (result: CarPhotoResult) => string[] }) {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    carPhotoApi.status().then((s) => setEnabled(s.enabled)).catch(() => undefined);
  }, []);

  const read = async (file: File) => {
    setBusy(true);
    setMessage("Reading the photo. This can take a few seconds.");
    try {
      const result = await carPhotoApi.read(file);
      const filled = onRead(result);
      if (result.image_type === "other") setMessage("We couldn't see a car or an RC in this photo. Try another one.");
      else if (filled.length === 0) setMessage("Nothing new to fill in from this photo. Try a clearer one, or type the details.");
      else setMessage(`Filled in: ${filled.join(", ")}. Please check them, because a photo can be misread.`);
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "We couldn't read this photo. Please fill in the details yourself.");
    } finally {
      setBusy(false);
    }
  };

  if (!enabled) return null;
  return (
    <div className="rounded-xl border border-line bg-elevated/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <p className="text-sm font-bold">Fill in from a photo</p>
          <p className="mt-0.5 text-xs text-muted">
            Use a clear photo of the car with its number plate, or of the front of your RC. An AI service (Anthropic) reads
            it. CarVypaar doesn&apos;t save it or add it to your listing.
          </p>
        </div>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-label="Photo of the car or its RC"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // the same photo can be chosen again
            if (file) void read(file);
          }}
        />
        <Button type="button" variant="outline" loading={busy} onClick={() => input.current?.click()}>
          {!busy && <Camera className="h-4 w-4" aria-hidden />}
          {busy ? "Reading" : "Choose photo"}
        </Button>
      </div>
      <p role="status" className="mt-2 text-sm empty:hidden">{message}</p>
    </div>
  );
}
