"use client";

import { clsx } from "clsx";
import { MessageSquareReply, Star } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/Button";
import { TextArea } from "@/components/ui/Input";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import { dealersApi } from "@/lib/dealers";
import { timeAgo } from "@/lib/format";
import type { DealerReview, DealerReviewList } from "@/lib/types";

const err = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={clsx("inline-flex", className)} aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} aria-hidden className={clsx("h-4 w-4", i <= Math.round(value) ? "fill-accent text-accent" : "text-line")} />
      ))}
    </span>
  );
}

function StarPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  const words = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];
  return (
    <div className="flex items-center gap-3">
      <div className="flex" role="radiogroup" aria-label="Your rating" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={`${i} star${i === 1 ? "" : "s"}`}
            onClick={() => onChange(i)} onMouseEnter={() => setHover(i)} className="p-0.5">
            <Star className={clsx("h-7 w-7 transition-colors", i <= shown ? "fill-accent text-accent" : "text-line")} aria-hidden />
          </button>
        ))}
      </div>
      <span className="text-sm font-semibold">{words[shown]}</span>
    </div>
  );
}

function ReplyForm({ onSubmit }: { onSubmit: (text: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-2 flex items-center gap-1 text-xs font-semibold text-ink hover:underline">
        <MessageSquareReply className="h-3.5 w-3.5" aria-hidden /> Reply publicly
      </button>
    );
  }
  return (
    <form className="mt-3 space-y-2" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      if (await onSubmit(text.trim())) { setOpen(false); setText(""); }
      setBusy(false);
    }}>
      <TextArea label="Your reply" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={2} required />
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
        <Button type="submit" size="sm" loading={busy} disabled={!text.trim()}>Post reply</Button>
      </div>
    </form>
  );
}

/** Star rating summary, every review, a form for buyers who contacted the dealer, and replies for the team. */
export function DealerReviews({ slug, dealerName, onRatingChange }: {
  slug: string; dealerName: string; onRatingChange?: (avg: number | null, count: number) => void;
}) {
  const { user } = useAuth();
  const [data, setData] = useState<DealerReviewList | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await dealersApi.reviews(slug);
      setData(d);
      onRatingChange?.(d.rating_avg, d.rating_count);
      if (d.mine) { setRating(d.mine.rating); setComment(d.mine.comment); }
    } catch {
      setData(null);
    }
  }, [slug, onRatingChange]);
  useEffect(() => { void load(); }, [load, user?.id]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rating) return;
    setBusy(true);
    try {
      await dealersApi.saveReview(slug, rating, comment.trim());
      toast.success("Thanks! Your review is posted.");
      setEditing(false);
      await load();
    } catch (e2) {
      toast.error(err(e2, "Couldn't post your review"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await dealersApi.deleteReview(slug);
      setRating(0);
      setComment("");
      toast.success("Review deleted");
      await load();
    } catch (e) {
      toast.error(err(e, "Couldn't delete your review"));
    } finally {
      setBusy(false);
    }
  };

  const reply = async (r: DealerReview, text: string) => {
    try {
      await dealersApi.replyToReview(slug, r.id, text);
      toast.success("Reply posted");
      await load();
      return true;
    } catch (e) {
      toast.error(err(e, "Couldn't post the reply"));
      return false;
    }
  };

  if (!data) return null;
  const showForm = data.can_review && (!data.mine || editing);

  return (
    <section id="reviews" className="mt-12 scroll-mt-24 space-y-5" aria-labelledby="reviews-title">
      <h2 id="reviews-title" className="font-display text-2xl font-bold">Buyer reviews</h2>

      <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
        <div className="glass h-fit rounded-2xl p-6">
          {data.rating_avg !== null ? (
            <>
              <p className="font-display text-5xl font-extrabold tabular-nums">{data.rating_avg.toFixed(1)}</p>
              <Stars value={data.rating_avg} className="mt-1" />
              <p className="mt-1 text-sm text-muted">{data.rating_count} review{data.rating_count === 1 ? "" : "s"}</p>
              <ul className="mt-4 space-y-1.5 text-xs">
                {[5, 4, 3, 2, 1].map((star) => {
                  const n = data.breakdown[String(star)] ?? 0;
                  return (
                    <li key={star} className="flex items-center gap-2">
                      <span className="w-6 tabular-nums">{star}★</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-elevated">
                        <span className="block h-full rounded-full bg-accent" style={{ width: `${data.rating_count ? (n / data.rating_count) * 100 : 0}%` }} />
                      </span>
                      <span className="w-6 text-right tabular-nums text-muted">{n}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p className="text-sm text-muted">No reviews yet.</p>
          )}
          {!user ? (
            <p className="mt-4 border-t border-line/60 pt-4 text-xs text-muted">
              <Link href={`/login?next=/dealers/${slug}`} className="font-semibold text-ink hover:underline">Sign in</Link> to review {dealerName} after you&apos;ve contacted them about a car.
            </p>
          ) : !data.can_review && !data.is_team ? (
            <p className="mt-4 border-t border-line/60 pt-4 text-xs text-muted">
              You can review {dealerName} after you message them, make an offer or book a test drive.
            </p>
          ) : null}
        </div>

        <div className="space-y-4">
          {showForm && (
            <form onSubmit={submit} className="glass space-y-4 rounded-2xl p-6">
              <h3 className="font-semibold">{data.mine ? "Edit your review" : `Rate ${dealerName}`}</h3>
              <StarPicker value={rating} onChange={setRating} />
              <TextArea label="Your experience (optional)" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} rows={3}
                placeholder="How was the car, the paperwork, the people?" hint={`${comment.length}/1000`} />
              <div className="flex justify-end gap-2">
                {data.mine && <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
                <Button type="submit" loading={busy} disabled={!rating}>{data.mine ? "Save" : "Post review"}</Button>
              </div>
            </form>
          )}

          {data.items.length === 0 && !showForm ? (
            <p className="glass rounded-2xl p-8 text-center text-sm text-muted">Be the first to share your experience.</p>
          ) : (
            <ul className="space-y-3">
              {data.items.map((r) => (
                <li key={r.id} className="glass rounded-2xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <Stars value={r.rating} />
                      <span className="text-sm font-semibold">{r.author}{r.is_mine && <span className="font-normal text-muted"> (you)</span>}</span>
                    </div>
                    <span className="text-xs text-muted">{timeAgo(r.updated_at)}</span>
                  </div>
                  {r.comment && <p className="mt-2 whitespace-pre-line text-sm">{r.comment}</p>}
                  {r.reply && (
                    <div className="mt-3 rounded-xl bg-elevated/60 p-3 text-sm">
                      <p className="text-xs font-semibold text-ink">Reply from {dealerName}</p>
                      <p className="mt-1 whitespace-pre-line">{r.reply}</p>
                    </div>
                  )}
                  {r.is_mine && !editing && (
                    <div className="mt-2 flex gap-3 text-xs font-semibold">
                      <button type="button" onClick={() => setEditing(true)} className="text-ink hover:underline">Edit</button>
                      <button type="button" onClick={remove} disabled={busy} className="text-muted hover:text-ink">Delete</button>
                    </div>
                  )}
                  {data.is_team && !r.reply && <ReplyForm onSubmit={(text) => reply(r, text)} />}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
