"use client";

import { clsx } from "clsx";
import { Check, Link2, MessageCircle, Share2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

/** Share a page: the phone's own share sheet when there is one, else WhatsApp or copy link. */
export function ShareButton({ title, text, className }: { title: string; text: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const url = () => window.location.href.split("#")[0];

  const share = async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url: url() });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return; // the user closed the share sheet
      }
    }
    setOpen((o) => !o);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url());
      setCopied(true);
      toast.success("Link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy the link");
    }
  };

  return (
    <div ref={ref} className={clsx("relative", className)}>
      <button type="button" onClick={share} aria-expanded={open} aria-haspopup="menu"
        className="flex h-10 items-center gap-2 rounded-xl border border-line px-3 text-sm font-semibold hover:border-accent hover:text-ink">
        <Share2 className="h-4 w-4" aria-hidden /> Share
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-2 w-52 overflow-hidden rounded-xl border border-line bg-surface shadow-lift">
          <a role="menuitem" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url()}`)}`} target="_blank" rel="noopener noreferrer"
            onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-3 text-sm hover:bg-elevated">
            <MessageCircle className="h-4 w-4 text-[#25D366]" aria-hidden /> Share on WhatsApp
          </a>
          <button type="button" role="menuitem" onClick={copy} className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm hover:bg-elevated">
            {copied ? <Check className="h-4 w-4" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />} Copy link
          </button>
        </div>
      )}
    </div>
  );
}
