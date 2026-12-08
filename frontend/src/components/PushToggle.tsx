"use client";

import { clsx } from "clsx";
import { Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { currentSubscription, disablePush, enablePush, pushConfig, pushSupported } from "@/lib/push";

/** "Phone notifications" switch. Hidden when the server or the browser can't do Web Push. */
export function PushToggle({ className }: { className?: string }) {
  const [available, setAvailable] = useState(false);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    pushConfig().then(async (c) => {
      if (!alive || !c.enabled || !pushSupported()) return;
      setAvailable(true);
      const sub = await currentSubscription().catch(() => null);
      if (alive) setOn(!!sub && Notification.permission === "granted");
    });
    return () => { alive = false; };
  }, []);

  if (!available) return null;

  const toggle = async () => {
    setBusy(true);
    try {
      if (on) {
        await disablePush();
        setOn(false);
        toast.success("Phone notifications turned off");
      } else {
        await enablePush();
        setOn(true);
        toast.success("Done! You'll get notifications even when CarVypaar is closed.");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't change notifications");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={clsx("flex items-center gap-3", className)}>
      <Smartphone className="h-4 w-4 shrink-0 text-ink" aria-hidden />
      <span className="min-w-0 flex-1 text-xs">
        <span className="block font-semibold">Phone notifications</span>
        <span className="text-muted">Offers, messages and price drops, even when the site is closed</span>
      </span>
      <button type="button" role="switch" aria-checked={on} aria-label="Phone notifications" disabled={busy} onClick={toggle}
        className={clsx("relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50", on ? "bg-accent" : "bg-line")}>
        <span className={clsx("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
      </button>
    </div>
  );
}
