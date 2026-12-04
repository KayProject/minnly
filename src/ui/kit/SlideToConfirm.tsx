"use client";
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";

const HANDLE = 44, INSET = 4;

/**
 * Drag the handle to the end to confirm an action that can't be undone. Letting go early springs it back.
 * Keyboard and screen readers: the handle is a button, and activating it confirms.
 */
export function SlideToConfirm({ label, busyLabel, onConfirm, disabled = false, busy = false }: { label: string; busyLabel: string; onConfirm: () => void; disabled?: boolean; busy?: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0);
  const [drag, setDrag] = useState(false);
  const locked = disabled || busy;
  const [travel, setTravel] = useState(1);
  // When the work finishes (or fails), the handle goes back to the start.
  const [wasBusy, setWasBusy] = useState(busy);
  if (busy !== wasBusy) { setWasBusy(busy); if (!busy) setP(0); }

  useEffect(() => {
    const el = track.current; if (!el) return;
    const ro = new ResizeObserver(() => setTravel(el.clientWidth - HANDLE - INSET * 2));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const move = (e: PointerEvent) => {
    if (!drag || !track.current) return;
    const r = track.current.getBoundingClientRect();
    setP(Math.max(0, Math.min(1, (e.clientX - r.left - INSET - HANDLE / 2) / travel)));
  };
  const end = (e: PointerEvent) => {
    if (!drag) return;
    setDrag(false);
    try { (e.target as HTMLElement).releasePointerCapture(e.pointerId); } catch {}
    if (p > 0.92 && !locked) { setP(1); onConfirm(); } else setP(0);
  };
  // Enter, Space and a screen reader's activate all arrive as a click with no pointer behind it.
  const press = (e: MouseEvent) => {
    if (e.detail !== 0 || locked) return;
    setP(1);
    onConfirm();
  };
  const shown = busy ? 1 : p;

  return (
    <div ref={track} className={`slide${locked ? " is-locked" : ""}${drag ? " is-drag" : ""}`} style={{ ["--p" as string]: shown, ["--travel" as string]: `${travel}px` }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      <span className="slide-fill" aria-hidden="true" />
      <span className="slide-text" aria-hidden="true">{busy ? busyLabel : label}</span>
      <button
        type="button"
        className="slide-handle"
        aria-label={busy ? busyLabel : `${label}. Press to confirm.`}
        disabled={disabled}
        aria-busy={busy}
        onPointerDown={(e) => { if (locked) return; setDrag(true); (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
        onClick={press}
      >
        {busy ? (
          <svg viewBox="0 0 24 24" width="18" height="18" className="slide-spin" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.2-8.6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>
        ) : (
          // Phosphor ArrowRight, bold weight.
          <svg viewBox="0 0 256 256" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M224.49,136.49l-72,72a12,12,0,0,1-17-17L187,140H40a12,12,0,0,1,0-24H187L135.51,64.48a12,12,0,0,1,17-17l72,72A12,12,0,0,1,224.49,136.49Z" /></svg>
        )}
      </button>
    </div>
  );
}
