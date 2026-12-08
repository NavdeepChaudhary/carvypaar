"use client";

import { ExternalLink, ImagePlus } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api";
import { ACCEPTED_IMAGE_TYPES, MAX_UPLOAD_MB } from "@/lib/constants";
import { dealersApi } from "@/lib/dealers";
import type { Dealership, DealerRole } from "@/lib/types";

import { DealerForm } from "./DealerForm";
import { DealerLogo } from "./DealerLogo";

/** Business details and logo. Owners edit; staff see them read-only. */
export function DealerProfile({ dealer, role, onChange }: { dealer: Dealership; role: DealerRole; onChange: (d: Dealership) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const isOwner = role === "owner";

  const uploadLogo = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      toast.error(`The logo must be under ${MAX_UPLOAD_MB} MB`);
      return;
    }
    setUploading(true);
    try {
      onChange(await dealersApi.uploadLogo(file));
      toast.success("Logo updated");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't upload the logo");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[18rem_1fr]">
      <aside className="glass h-fit space-y-4 rounded-2xl p-6 text-center">
        <DealerLogo dealer={dealer} className="mx-auto h-28 w-28 text-3xl" />
        {isOwner && (
          <>
            <input ref={fileRef} type="file" accept={ACCEPTED_IMAGE_TYPES.join(",")} className="sr-only" id="dealer-logo"
              onChange={(e) => uploadLogo(e.target.files?.[0])} />
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} loading={uploading}>
              <ImagePlus className="h-4 w-4" aria-hidden /> {dealer.logo_url ? "Change logo" : "Upload logo"}
            </Button>
          </>
        )}
        {dealer.status === "approved" && (
          <Link href={`/dealers/${dealer.slug}`} className="flex items-center justify-center gap-1 text-sm font-semibold text-ink hover:underline">
            View your showroom <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </Link>
        )}
      </aside>

      <section className="glass rounded-2xl p-6">
        {isOwner ? (
          <DealerForm
            initial={dealer}
            submitLabel="Save changes"
            onSubmit={async (data) => {
              try {
                const updated = await dealersApi.update(data);
                onChange(updated);
                toast.success(updated.status === "pending" && dealer.status === "rejected" ? "Saved and sent for review again" : "Saved");
              } catch (e) {
                return e instanceof ApiError ? e.message : "Couldn't save";
              }
            }}
          />
        ) : (
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            {([
              ["Name", dealer.name], ["Phone", dealer.phone], ["Email", dealer.email], ["Website", dealer.website],
              ["Address", dealer.address], ["City", dealer.city], ["GSTIN", dealer.gst_number],
            ] as const).map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{label}</dt>
                <dd className="mt-1">{value || "–"}</dd>
              </div>
            ))}
            <p className="text-xs text-muted sm:col-span-2">Only the owner can change these details.</p>
          </dl>
        )}
      </section>
    </div>
  );
}
