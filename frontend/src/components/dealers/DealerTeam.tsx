"use client";

import { Mail, UserPlus, X } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import { dealersApi } from "@/lib/dealers";
import { timeAgo } from "@/lib/format";
import type { DealerMember, DealerRole, DealerTeam as Team } from "@/lib/types";

const err = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/** Team members (everyone manages every car) and, for the owner, invites. */
export function DealerTeam({ role, onLeft }: { role: DealerRole; onLeft: () => void }) {
  const { user } = useAuth();
  const isOwner = role === "owner";
  const [team, setTeam] = useState<Team | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<DealerMember | null>(null);
  const [leaving, setLeaving] = useState(false);

  const load = useCallback(() => dealersApi.team().then(setTeam).catch((e) => toast.error(err(e, "Couldn't load your team"))), []);
  useEffect(() => { load(); }, [load]);

  const invite = async (e: FormEvent) => {
    e.preventDefault();
    setBusy("invite");
    try {
      await dealersApi.invite(email.trim());
      toast.success(`Invite sent. ${email.trim()} can accept it from their Dealer page after signing in.`);
      setEmail("");
      await load();
    } catch (e2) {
      toast.error(err(e2, "Couldn't send the invite"));
    } finally {
      setBusy(null);
    }
  };

  const run = async (key: string, action: () => Promise<unknown>, done: string) => {
    setBusy(key);
    try {
      await action();
      toast.success(done);
      await load();
      return true;
    } catch (e) {
      toast.error(err(e, "Action failed"));
      return false;
    } finally {
      setBusy(null);
    }
  };

  if (!team) return <Skeleton className="h-80 rounded-2xl" />;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold">Team ({team.members.length})</h2>
        <ul className="glass divide-y divide-line rounded-2xl">
          {team.members.map((m) => (
            <li key={m.user_id} className="flex flex-wrap items-center gap-4 p-4">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-elevated font-display font-bold">
                {m.full_name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">
                  {m.full_name} {m.user_id === user?.id && <span className="text-xs font-normal text-muted">(you)</span>}
                </p>
                <p className="truncate text-xs text-muted">{m.email} · {m.listings} car{m.listings === 1 ? "" : "s"} · joined {timeAgo(m.joined_at)}</p>
              </div>
              <span className="rounded-full bg-elevated px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide">{m.role}</span>
              {isOwner && m.role !== "owner" && (
                <Button size="sm" variant="outline" onClick={() => setRemoving(m)}>Remove</Button>
              )}
            </li>
          ))}
        </ul>
        {!isOwner && (
          <Button variant="ghost" size="sm" onClick={() => setLeaving(true)}>Leave this dealership</Button>
        )}
      </section>

      {isOwner ? (
        <aside className="space-y-4">
          <form onSubmit={invite} className="glass space-y-3 rounded-2xl p-6">
            <h3 className="flex items-center gap-2 font-semibold"><UserPlus className="h-4 w-4 text-ink" aria-hidden /> Invite a team member</h3>
            <p className="text-sm text-muted">They sign in to CarVypaar with this email and accept from their Dealer page. Team members can add, edit and sell every car, and reply to offers.</p>
            <label htmlFor="invite-email" className="sr-only">Email</label>
            <input id="invite-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} maxLength={255}
              placeholder="name@example.com" autoComplete="off"
              className="h-11 w-full rounded-xl border border-line bg-elevated/60 px-4 text-sm focus:border-accent focus:outline-none" />
            <Button type="submit" className="w-full" loading={busy === "invite"}>Send invite</Button>
          </form>
          {team.invites.length > 0 && (
            <div className="glass rounded-2xl p-6">
              <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Waiting to accept</h3>
              <ul className="mt-3 space-y-2">
                {team.invites.map((i) => (
                  <li key={i.id} className="flex items-center gap-2 text-sm">
                    <Mail className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{i.email}</span>
                    <button type="button" aria-label={`Cancel the invite to ${i.email}`} disabled={busy === `i${i.id}`}
                      onClick={() => run(`i${i.id}`, () => dealersApi.cancelInvite(i.id), "Invite cancelled")}
                      className="grid h-8 w-8 place-items-center rounded-lg hover:bg-elevated hover:text-ink">
                      <X className="h-4 w-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      ) : (
        <aside className="glass h-fit rounded-2xl p-6 text-sm text-muted">
          Only the dealership&apos;s owner can invite or remove team members.
        </aside>
      )}

      <Modal open={!!removing} onClose={() => setRemoving(null)} title={`Remove ${removing?.full_name ?? ""}?`}
        description="They lose access to the dealership's cars. The cars they listed stay in your showroom, under your name.">
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setRemoving(null)}>Cancel</Button>
          <Button loading={busy === "remove"}
            onClick={async () => { if (removing && await run("remove", () => dealersApi.removeMember(removing.user_id), "Removed from the team")) setRemoving(null); }}>
            Remove
          </Button>
        </div>
      </Modal>

      <Modal open={leaving} onClose={() => setLeaving(false)} title="Leave this dealership?"
        description="You lose access to its cars. Cars you listed stay in the showroom, under the owner's name.">
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setLeaving(false)}>Stay</Button>
          <Button loading={busy === "leave"}
            onClick={async () => {
              setBusy("leave");
              try { await dealersApi.leave(); toast.success("You left the dealership"); setLeaving(false); onLeft(); }
              catch (e) { toast.error(err(e, "Couldn't leave")); }
              finally { setBusy(null); }
            }}>
            Leave
          </Button>
        </div>
      </Modal>
    </div>
  );
}
