"use client";

import { clsx } from "clsx";
import { ArrowLeft, MessageSquare, Send } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useSocket, type SocketMessage } from "@/hooks/useSocket";
import { ApiError } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import { messagesApi } from "@/lib/listings";
import type { AppNotification, Message, PublicUser } from "@/lib/types";

interface Thread {
  key: string;
  listingId: number;
  listingTitle: string;
  other: PublicUser;
  messages: Message[]; // oldest first
  unread: number;
}

/** On a dealer car I sell (alone or with my team), the buyer is the other side of every message. */
const sellingTo = (m: Message, meId: number) => (m.customer && m.customer.id !== meId ? m.customer : null);

/** Sent by my side: me, or a teammate answering the same buyer. */
export function isMine(m: Message, meId: number): boolean {
  const buyer = sellingTo(m, meId);
  return buyer ? m.sender.id !== buyer.id : m.sender.id === meId;
}

/** Waiting for my side to read it. */
export function isIncomingUnread(m: Message, meId: number): boolean {
  return !m.read_at && !isMine(m, meId) && (m.recipient.id === meId || !!sellingTo(m, meId));
}

/** Group a flat message list into conversations: one per (listing, other person). A dealer team
 *  shares one conversation per buyer, whichever teammate answered. */
function toThreads(messages: Message[], meId: number): Thread[] {
  const map = new Map<string, Thread>();
  for (const m of messages) {
    const other = sellingTo(m, meId) ?? (m.sender.id === meId ? m.recipient : m.sender);
    const key = `${m.listing_id}:${other.id}`;
    const t = map.get(key) ?? { key, listingId: m.listing_id, listingTitle: m.listing_title, other, messages: [], unread: 0 };
    t.messages.push(m);
    if (isIncomingUnread(m, meId)) t.unread++;
    map.set(key, t);
  }
  const threads = [...map.values()];
  threads.forEach((t) => t.messages.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id));
  return threads.sort((a, b) => b.messages.at(-1)!.created_at.localeCompare(a.messages.at(-1)!.created_at));
}

/** Fallback refresh while the tab is visible, in case the live connection is down. */
const POLL_MS = 20_000;

export function MessagesTab({ meId }: { meId: number }) {
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  // ?message=123 (from a "sent you a message" notification) opens that conversation.
  const focusMessageId = Number(useSearchParams().get("message")) || null;

  const load = useCallback(() => {
    messagesApi
      .list()
      .then(setMessages)
      .catch(() => setMessages((cur) => cur ?? []));
  }, []);

  useEffect(() => load(), [load]);

  // Keep conversations current: refetch when a new message notification arrives over the
  // live connection, when the window regains focus, and every POLL_MS while it's visible.
  const onSocketMessage = useCallback(
    (msg: SocketMessage) => {
      if (msg.type === "notification" && (msg.notification as AppNotification | undefined)?.type === "message") load();
    },
    [load],
  );
  useSocket("/api/ws/notifications", onSocketMessage, { authenticate: true, authKey: meId });
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && load();
    const timer = window.setInterval(() => document.visibilityState === "visible" && load(), POLL_MS);
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const threads = useMemo(() => (messages ? toThreads(messages, meId) : []), [messages, meId]);
  const active = threads.find((t) => t.key === activeKey) ?? null;

  // Open the conversation a notification pointed at, once per link. If the message isn't in
  // the list yet (it arrived after the last load), reload once and try again.
  const openedFor = useRef<number | null>(null);
  const reloadedFor = useRef<number | null>(null);
  useEffect(() => {
    if (!focusMessageId || !messages || openedFor.current === focusMessageId) return;
    const thread = threads.find((t) => t.messages.some((m) => m.id === focusMessageId));
    if (thread) {
      openedFor.current = focusMessageId;
      setActiveKey(thread.key);
    } else if (reloadedFor.current !== focusMessageId) {
      reloadedFor.current = focusMessageId;
      load();
    }
  }, [focusMessageId, messages, threads, load]);

  // Mark incoming messages read when a conversation is opened.
  useEffect(() => {
    if (!active) return;
    const unread = active.messages.filter((m) => isIncomingUnread(m, meId));
    if (!unread.length) return;
    const now = new Date().toISOString();
    Promise.allSettled(unread.map((m) => messagesApi.markRead(m.id))).then(() =>
      setMessages((list) => list?.map((m) => (unread.some((u) => u.id === m.id) ? { ...m, read_at: now } : m)) ?? null),
    );
  }, [active, meId]);

  // Block body on purpose: newer browsers make scrollIntoView() return a Promise, and an effect
  // that returns anything but a cleanup function crashes React when it re-runs or unmounts.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [active?.messages.length]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!active || !draft.trim()) return;
    setSending(true);
    try {
      const last = active.messages[active.messages.length - 1];
      const sent = await messagesApi.reply(last.id, draft.trim());
      setMessages((list) => [sent, ...(list ?? [])]);
      setDraft("");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't send message");
    } finally {
      setSending(false);
    }
  };

  if (!messages) return <Skeleton className="h-96 rounded-2xl" />;
  if (!threads.length) {
    return <EmptyState icon={MessageSquare} title="No messages yet" body="Conversations with buyers and sellers appear here." />;
  }

  return (
    <div className="glass grid min-h-[28rem] overflow-hidden rounded-2xl md:grid-cols-[300px_1fr]">
      <ul className={clsx("divide-y divide-line/60 border-line/60 md:border-r", active && "hidden md:block")} aria-label="Conversations">
        {threads.map((t) => {
          const last = t.messages[t.messages.length - 1];
          return (
            <li key={t.key}>
              <button type="button" onClick={() => setActiveKey(t.key)} aria-current={t.key === activeKey || undefined}
                className={clsx("w-full p-4 text-left transition-colors hover:bg-elevated/60", t.key === activeKey && "bg-elevated")}>
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-semibold">{t.other.full_name}</p>
                  {t.unread > 0 && (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-on-accent" aria-label={`${t.unread} unread`}>
                      {t.unread}
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-ink">{t.listingTitle}</p>
                <p className="mt-1 truncate text-xs text-muted">{last.body}</p>
              </button>
            </li>
          );
        })}
      </ul>

      {active ? (
        <div className="flex min-h-[28rem] flex-col">
          <div className="flex items-center gap-3 border-b border-line/60 p-4">
            <button type="button" onClick={() => setActiveKey(null)} className="rounded-lg p-1 hover:bg-elevated md:hidden" aria-label="Back to conversations">
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="font-semibold">{active.other.full_name}</p>
              <Link href={`/cars/${active.listingId}`} className="block truncate text-xs text-ink hover:underline">{active.listingTitle}</Link>
            </div>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            {active.messages.map((m) => {
              const mine = isMine(m, meId);
              const teammate = mine && m.sender.id !== meId; // a colleague at my dealership answered
              return (
                <div key={m.id} className={clsx("flex", mine ? "justify-end" : "justify-start")}>
                  <div className={clsx("max-w-[80%] rounded-2xl px-4 py-2.5 text-sm", mine ? "rounded-br-sm bg-accent text-on-accent" : "rounded-bl-sm bg-elevated")}>
                    {teammate && <p className="mb-0.5 text-[11px] font-bold text-on-accent/80">{m.sender.full_name}</p>}
                    <p className="whitespace-pre-line break-words">{m.body}</p>
                    <p className={clsx("mt-1 text-[10px]", mine ? "text-on-accent/70" : "text-muted")}>{timeAgo(m.created_at)}</p>
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>
          <form onSubmit={send} className="flex gap-2 border-t border-line/60 p-3">
            <label htmlFor="reply" className="sr-only">Reply</label>
            <input id="reply" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={2000} placeholder="Write a reply…"
              className="h-11 flex-1 rounded-xl border border-line bg-elevated/60 px-4 text-sm focus:border-accent focus:outline-none" />
            <button type="submit" disabled={sending || !draft.trim()} aria-label="Send reply"
              className="grid h-11 w-11 place-items-center rounded-xl bg-accent text-on-accent disabled:opacity-50">
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      ) : (
        <div className="hidden place-items-center p-8 text-sm text-muted md:grid">Select a conversation</div>
      )}
    </div>
  );
}
