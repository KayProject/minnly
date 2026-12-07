"use client";
/* eslint-disable @next/next/no-img-element -- small local gift pictures, no resizing needed */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "./status.css";

export type Tone = "ok" | "bad" | "wait" | "off" | "info";

// Remix Icon: check, close and shut-down lines, notification fill.
const ICON: Record<Tone, ReactNode> = {
  ok: <path d="M9.9997 15.1709L19.1921 5.97852L20.6063 7.39273L9.9997 17.9993L3.63574 11.6354L5.04996 10.2212L9.9997 15.1709Z" />,
  bad: <path d="M11.9997 10.5865L16.9495 5.63672L18.3637 7.05093L13.4139 12.0007L18.3637 16.9504L16.9495 18.3646L11.9997 13.4149L7.04996 18.3646L5.63574 16.9504L10.5855 12.0007L5.63574 7.05093L7.04996 5.63672L11.9997 10.5865Z" />,
  off: <path d="M6.26489 3.80698L7.41191 5.44558C5.34875 6.89247 4 9.28873 4 12C4 16.4183 7.58172 20 12 20C16.4183 20 20 16.4183 20 12C20 9.28873 18.6512 6.89247 16.5881 5.44558L17.7351 3.80698C20.3141 5.61559 22 8.61091 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 8.61091 3.68594 5.61559 6.26489 3.80698ZM11 12V2H13V12H11Z" />,
  info: <path d="M20 17H22V19H2V17H4V10C4 5.58172 7.58172 2 12 2C16.4183 2 20 5.58172 20 10V17ZM9 21H15V23H9V21Z" />,
  wait: null,
};

/** The small round badge that says how it went: a tick, a cross, a power sign, a bell, or three waiting dots. */
export function ToneBadge({ tone, size = "md" }: { tone: Tone; size?: "sm" | "md" }) {
  return (
    <span className={`tn tn-${tone} is-${size}`} aria-hidden="true">
      {tone === "wait" ? <span className="tn-dots"><i /><i /><i /></span> : <svg viewBox="0 0 24 24" fill="currentColor">{ICON[tone]}</svg>}
    </span>
  );
}

/**
 * A whole-screen outcome: success, failure, waiting, switched off. A dark stage with the gift on it and a badge,
 * then one title and one line. Buttons go in the screen's dock, like every other screen.
 */
export function StatusArt({ tone, gift }: { tone: Tone; gift?: "open" | "closed" }) {
  const pic = gift ?? (tone === "ok" ? "open" : "closed");
  return (
    <div className={`rs-stage is-${tone}`}>
      <div className="rs-pic">
        <img src={`/gift/${pic}-sm.webp`} alt="" width={136} height={136} />
        <ToneBadge tone={tone} />
      </div>
    </div>
  );
}

export function Status({ tone, title, children, gift }: { tone: Tone; title: string; children?: ReactNode; gift?: "open" | "closed" }) {
  return (
    <div className="rs">
      <StatusArt tone={tone} gift={gift} />
      <div className="ap-head">
        <h1 className="ap-title" tabIndex={-1}>{title}</h1>
        {children && <div className="ap-sub rs-body">{children}</div>}
      </div>
    </div>
  );
}

/**
 * A centred alert for a decision or a problem: badge, title, a line, then the buttons.
 * Escape and the backdrop close it unless `busy`.
 */
export function Alert({ open, onClose, tone = "info", title, children, actions, busy = false }: { open: boolean; onClose: () => void; tone?: Tone; title: string; children?: ReactNode; actions: ReactNode; busy?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="ap-alert"
      aria-labelledby="alert-t"
      onCancel={(e) => { if (busy) e.preventDefault(); }}
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}
    >
      <div className="ap-alert-in">
        <ToneBadge tone={tone} />
        <h2 id="alert-t" className="ap-alert-t">{title}</h2>
        {children && <div className="ap-alert-body">{children}</div>}
        <div className="ap-alert-actions">{actions}</div>
      </div>
    </dialog>
  );
}

/** A short line that slides down from the top and leaves by itself: "Link copied". */
const never = () => () => {};
export function useToast() {
  const client = useSyncExternalStore(never, () => true, () => false);
  const [text, setText] = useState<{ t: string; tone: Tone; n: number } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!text) return;
    // A manual popover joins the top layer, so the toast shows above an open sheet or dialog.
    const w = wrap.current;
    if (w?.showPopover) {
      if (w.matches(":popover-open")) w.hidePopover();
      w.showPopover();
    }
    const id = setTimeout(() => setText(null), 2600);
    return () => clearTimeout(id);
  }, [text]);
  const show = (t: string, tone: Tone = "ok") => setText({ t, tone, n: Date.now() });
  const node = !client ? null : createPortal(
    <div ref={wrap} popover="manual" className="ap-toast-wrap" role="status" aria-live="polite">
      {text && <div className="ap-toast" key={text.n}><ToneBadge tone={text.tone} size="sm" />{text.t}</div>}
    </div>,
    document.body,
  );
  return { toast: show, toastNode: node };
}
