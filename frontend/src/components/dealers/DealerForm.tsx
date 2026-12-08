"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { Input, TextArea } from "@/components/ui/Input";
import type { Dealership, DealershipInput } from "@/lib/types";

const EMPTY: DealershipInput = {
  name: "", phone: "", email: "", address: "", city: "", gst_number: "", website: "", description: "",
};

function fromDealership(d: Dealership): DealershipInput {
  return {
    name: d.name, phone: d.phone, email: d.email ?? "", address: d.address, city: d.city,
    gst_number: d.gst_number ?? "", website: d.website ?? "", description: d.description,
  };
}

/** Business details: used to apply for a dealer account and, later, to edit it. */
export function DealerForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial?: Dealership;
  submitLabel: string;
  /** Resolve to an error message to show it, or nothing on success. */
  onSubmit: (data: DealershipInput) => Promise<string | void>;
}) {
  const [form, setForm] = useState<DealershipInput>(initial ? fromDealership(initial) : EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof DealershipInput) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const blankToNull = (v: string | null) => (v && v.trim() ? v.trim() : null);
    const err = await onSubmit({
      ...form,
      email: blankToNull(form.email),
      gst_number: blankToNull(form.gst_number),
      website: blankToNull(form.website),
    });
    if (err) setError(err);
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Input label="Dealership name" value={form.name} onChange={set("name")} required minLength={2} maxLength={120}
          placeholder="e.g. Sharma Motors" autoComplete="organization" />
        <Input label="Showroom phone" value={form.phone} onChange={set("phone")} required maxLength={30} type="tel"
          placeholder="+91 98765 43210" autoComplete="tel" />
        <Input label="Business email (optional)" value={form.email ?? ""} onChange={set("email")} type="email" maxLength={255}
          placeholder="sales@yourshowroom.in" hint="Shown on your showroom page" />
        <Input label="Website (optional)" value={form.website ?? ""} onChange={set("website")} maxLength={300}
          placeholder="www.yourshowroom.in" />
      </div>
      <Input label="Showroom address" value={form.address} onChange={set("address")} required minLength={5} maxLength={300}
        placeholder="Shop no., street, area" autoComplete="street-address" />
      <div className="grid gap-5 sm:grid-cols-2">
        <Input label="City" value={form.city} onChange={set("city")} required minLength={2} maxLength={120}
          placeholder="e.g. Delhi" autoComplete="address-level2" />
        <Input label="GSTIN (optional)" value={form.gst_number ?? ""} onChange={set("gst_number")} maxLength={20}
          placeholder="27ABCDE1234F1Z5" hint="Helps us verify your business. Never shown publicly."
          className="uppercase" />
      </div>
      <TextArea label="About your dealership (optional)" value={form.description} onChange={set("description")}
        maxLength={3000} rows={4} hint={`${form.description.length}/3000. Years in business, brands you specialise in, warranty, financing…`} />
      {error && <p role="alert" className="whitespace-pre-line rounded-xl bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-400">{error}</p>}
      <div className="flex justify-end">
        <Button type="submit" loading={busy}>{submitLabel}</Button>
      </div>
    </form>
  );
}
