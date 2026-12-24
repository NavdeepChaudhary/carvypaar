"use client";

import { Select } from "@/components/ui/Select";
import { formatPrice } from "@/lib/format";
import type { NewCar } from "@/lib/newCars";

/** Optional variant picker, shown when the make and model are on sale new today. */
export function VariantField({ car, value, onPick }: { car: NewCar; value: string; onPick: (name: string) => void }) {
  const picked = car.variants.find((v) => v[0] === value);
  return (
    <div>
      <Select
        label="Variant (optional)"
        placeholder="Choose to fill in fuel, transmission and body type"
        options={car.variants.map(([name]) => ({ value: name, label: name }))}
        value={value}
        onChange={(e) => onPick(e.target.value)}
      />
      <p role="status" className="mt-1.5 text-xs text-muted">
        {picked
          ? `Filled in fuel, transmission and body type. Check them: an older ${car.model} may differ. New price today: ${formatPrice(picked[3])} (ex-showroom Delhi).`
          : `These are the variants sold today. Leave it empty if your ${car.model} isn't here.`}{" "}
        Data:{" "}
        <a href="https://variantwise.com/data" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
          VariantWise
        </a>
        , CC BY 4.0
      </p>
    </div>
  );
}
