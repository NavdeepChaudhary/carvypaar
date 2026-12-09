"use client";

import { clsx } from "clsx";
import { motion } from "framer-motion";
import {
  BadgeCheck,
  Building2,
  CarFront,
  Clock,
  FileSpreadsheet,
  LayoutDashboard,
  ShieldAlert,
  Store,
  Users,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { DealerCars } from "@/components/dealers/DealerCars";
import { DealerForm } from "@/components/dealers/DealerForm";
import { DealerImport } from "@/components/dealers/DealerImport";
import { DealerLogo } from "@/components/dealers/DealerLogo";
import { DealerOverview } from "@/components/dealers/DealerOverview";
import { DealerProfile } from "@/components/dealers/DealerProfile";
import { DealerTeam } from "@/components/dealers/DealerTeam";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { ApiError } from "@/lib/api";
import { dealersApi } from "@/lib/dealers";
import type { DealerMe, Dealership } from "@/lib/types";

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "cars", label: "Cars", icon: CarFront },
  { id: "import", label: "Bulk upload", icon: FileSpreadsheet },
  { id: "team", label: "Team", icon: Users },
  { id: "profile", label: "Business profile", icon: Building2 },
] as const;
type TabId = (typeof TABS)[number]["id"];

const errMsg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

function Shell({ children }: { children: ReactNode }) {
  return <div className="container-page pb-20 pt-10">{children}</div>;
}

function Notice({ tone, icon: Icon, title, children }: { tone: "amber" | "red"; icon: typeof Clock; title: string; children?: ReactNode }) {
  return (
    <div className={clsx("glass flex gap-4 rounded-2xl border-l-4 p-5",
      tone === "amber" ? "border-l-amber-500" : "border-l-red-500")} role="status">
      <Icon className={clsx("mt-0.5 h-5 w-5 shrink-0", tone === "amber" ? "text-amber-600 dark:text-amber-400" : "text-red-600 dark:text-red-400")} aria-hidden />
      <div className="space-y-1 text-sm">
        <p className="font-semibold">{title}</p>
        {children}
      </div>
    </div>
  );
}

/** Not a dealer yet: invites to accept, or the application form. */
function Join({ me, onDone }: { me: DealerMe; onDone: () => Promise<void> }) {
  const { reloadUser } = useAuth();
  const [busy, setBusy] = useState<number | null>(null);

  const answer = async (id: number, accept: boolean) => {
    setBusy(id);
    try {
      if (accept) {
        await dealersApi.acceptInvite(id);
        await reloadUser();
        toast.success("Welcome to the team!");
      } else {
        await dealersApi.declineInvite(id);
        toast.success("Invite declined");
      }
      await onDone();
    } catch (e) {
      toast.error(errMsg(e, "Something went wrong"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-10">
      {me.invites.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold">You&apos;ve been invited</h2>
          {me.invites.map((inv) => (
            <div key={inv.id} className="glass flex flex-wrap items-center gap-4 rounded-2xl p-5">
              <DealerLogo dealer={inv.dealership} className="h-12 w-12" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{inv.dealership.name}</p>
                <p className="text-sm text-muted">{inv.dealership.city}{inv.invited_by ? ` · invited by ${inv.invited_by}` : ""}</p>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" disabled={busy === inv.id} onClick={() => answer(inv.id, false)}>Decline</Button>
                <Button size="sm" loading={busy === inv.id} onClick={() => answer(inv.id, true)}>Join team</Button>
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="grid gap-8 lg:grid-cols-[20rem_1fr]">
        <div className="space-y-5">
          <h2 className="font-display text-2xl font-bold">Open a dealer account</h2>
          <ul className="space-y-4 text-sm">
            {[
              [Store, "Your own showroom page", "Every car you list, under your name and logo, at one link you can share."],
              [BadgeCheck, "Verified dealer badge", "Shown on each of your cars once we've checked your business."],
              [Users, "Your whole team", "Invite staff. Everyone can add, edit and sell your cars and answer offers."],
              [FileSpreadsheet, "Bulk upload", "Add up to 200 cars at once from a spreadsheet."],
            ].map(([Icon, title, body]) => {
              const I = Icon as typeof Store;
              return (
                <li key={title as string} className="flex gap-3">
                  <I className="mt-0.5 h-5 w-5 shrink-0 text-ink" aria-hidden />
                  <span><span className="font-semibold">{title as string}.</span> <span className="text-muted">{body as string}</span></span>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted">We review every application, usually within one working day.</p>
        </div>
        <div className="glass rounded-2xl p-6">
          <DealerForm
            submitLabel="Apply for a dealer account"
            onSubmit={async (data) => {
              try {
                await dealersApi.apply(data);
                toast.success("Application sent. We'll let you know once it's approved.");
                await onDone();
              } catch (e) {
                return errMsg(e, "Couldn't send your application");
              }
            }}
          />
        </div>
      </section>
    </div>
  );
}

function DealerPortal() {
  const { user, ready } = useRequireAuth();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<DealerMe | null>(null);
  const requested = params.get("tab");
  const tab: TabId = TABS.some((t) => t.id === requested) ? (requested as TabId) : "overview";
  const go = (id: TabId) => router.replace(`${pathname}?tab=${id}`, { scroll: false });

  const load = useCallback(async () => {
    try {
      setMe(await dealersApi.me());
    } catch (e) {
      toast.error(errMsg(e, "Couldn't load your dealer account"));
    }
  }, []);
  useEffect(() => { if (ready) void load(); }, [ready, load]);

  if (!ready || !user || !me) {
    return (
      <Shell>
        <div className="space-y-6" aria-busy="true">
          <Skeleton className="h-12 w-72" />
          <Skeleton className="h-12 w-full max-w-2xl rounded-xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </Shell>
    );
  }

  const d = me.dealership;
  const setDealer = (updated: Dealership) => setMe((m) => (m ? { ...m, dealership: updated } : m));

  return (
    <Shell>
      <div className="flex flex-wrap items-center gap-4 border-b-2 border-accent/60 pb-5">
        {d && <DealerLogo dealer={d} className="h-16 w-16 text-xl" />}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-ink">Dealer portal</p>
          <h1 className="mt-1 break-words font-display text-3xl font-extrabold sm:text-4xl">{d ? d.name : "Sell as a dealer"}</h1>
          {d?.status === "approved" && (
            <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-ink">
              <BadgeCheck className="h-4 w-4" aria-hidden /> Verified dealer · {d.city}
            </p>
          )}
        </div>
        {d?.status === "approved" && (
          <Link href={`/dealers/${d.slug}`} className="flex h-10 items-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold hover:border-accent hover:text-ink">
            <Store className="h-4 w-4" aria-hidden /> View showroom
          </Link>
        )}
      </div>

      <div className="mt-8">
        {!d || !me.role ? (
          <Join me={me} onDone={load} />
        ) : d.status === "pending" ? (
          <div className="space-y-6">
            <Notice tone="amber" icon={Clock} title="Your application is being reviewed">
              <p className="text-muted">We&apos;ll notify you as soon as it&apos;s approved, usually within one working day. You can still edit the details below.</p>
            </Notice>
            <DealerProfile dealer={d} role={me.role} onChange={setDealer} />
          </div>
        ) : d.status === "rejected" ? (
          <div className="space-y-6">
            <Notice tone="red" icon={XCircle} title="Your application wasn't approved">
              {d.rejection_reason && <p>Reason: {d.rejection_reason}</p>}
              <p className="text-muted">Update the details below and save to send it for review again.</p>
            </Notice>
            <DealerProfile dealer={d} role={me.role} onChange={setDealer} />
          </div>
        ) : d.status === "suspended" ? (
          <Notice tone="red" icon={ShieldAlert} title="This dealership is suspended">
            {d.rejection_reason && <p>Reason: {d.rejection_reason}</p>}
            <p className="text-muted">Your showroom is hidden and your team can&apos;t manage its cars. Contact <Link href="/contact" className="font-semibold text-ink hover:underline">support</Link> to restore it.</p>
          </Notice>
        ) : (
          <>
            <div className="flex gap-1 overflow-x-auto border-b border-line" role="tablist" aria-label="Dealer portal sections">
              {TABS.map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" role="tab" id={`dealer-tab-${id}`} aria-selected={tab === id} aria-controls={`dealer-panel-${id}`}
                  onClick={() => go(id)}
                  className={clsx("relative flex shrink-0 items-center gap-2 px-4 py-3 text-sm font-semibold transition-colors",
                    tab === id ? "text-ink" : "text-muted hover:text-fg")}>
                  <Icon className="h-4 w-4" aria-hidden /> {label}
                  {tab === id && <motion.span layoutId="dealer-tab" className="absolute inset-x-0 -bottom-px h-0.5 bg-accent shadow-glow" />}
                </button>
              ))}
            </div>
            <div className="mt-8" role="tabpanel" id={`dealer-panel-${tab}`} aria-labelledby={`dealer-tab-${tab}`}>
              {tab === "overview" && <DealerOverview onGo={go} />}
              {tab === "cars" && <DealerCars />}
              {tab === "import" && <DealerImport />}
              {tab === "team" && <DealerTeam role={me.role} onLeft={load} />}
              {tab === "profile" && <DealerProfile dealer={d} role={me.role} onChange={setDealer} />}
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}

export default function DealerPage() {
  return (
    <Suspense fallback={null}>
      <DealerPortal />
    </Suspense>
  );
}
