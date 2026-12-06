"use client";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { PillArrow } from "./PillButton";

const HOLD_MS = 1200;

// Remix Icon.
const Check = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M9.9997 15.1709L19.1921 5.97852L20.6063 7.39273L9.9997 17.9993L3.63574 11.6354L5.04996 10.2212L9.9997 15.1709Z" /></svg>
);

/**
 * The pill button for actions that matter: press and hold until it fills, then it fires.
 * Letting go early drains it back. Works with a finger, a mouse, or Space/Enter held down;
 * a screen reader's activate (a click with no pointer behind it) confirms straight away.
 * Long presses never select the label or open the copy menu. `mark` puts a letter (the person it goes to) in the chip.
 */
export function HoldButton({ children, busyLabel, busy = false, disabled = false, onConfirm, soft = false, className, mark }: { children: string; busyLabel?: string; busy?: boolean; disabled?: boolean; onConfirm: () => void; soft?: boolean; className?: string; mark?: string }) {
  const [p, setP] = useState(0);
  const [done, setDone] = useState(false);
  const [hint, setHint] = useState(false);
  const raf = useRef(0);
  const start = useRef(0);
  const holding = useRef(false);
  const locked = disabled || busy;

  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  // When the work ends, the button empties again for the next time.
  const [wasBusy, setWasBusy] = useState(busy);
  if (busy !== wasBusy) { setWasBusy(busy); if (!busy) { setP(0); setDone(false); } }

  function begin() {
    if (locked || holding.current || done) return;
    holding.current = true;
    setHint(false);
    start.current = performance.now();
    const tick = () => {
      const t = Math.min(1, (performance.now() - start.current) / HOLD_MS);
      setP(t);
      if (t >= 1) { holding.current = false; fire(); return; }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }
  function release() {
    if (!holding.current) return;
    holding.current = false;
    cancelAnimationFrame(raf.current);
    setP(0);
    setHint(true);
  }
  function fire() {
    setDone(true);
    navigator.vibrate?.(12);
    // If nothing keeps it busy, it empties again shortly after.
    window.setTimeout(() => { setDone(false); setP(0); }, 1600);
    onConfirm();
  }
  const press = (e: MouseEvent) => { if (e.detail === 0 && !locked && !done) { setP(1); fire(); } };

  const label = busy && busyLabel ? busyLabel : hint ? "Keep holding" : children;
  return (
    <button
      type="button"
      className={["pill pill-solid pill-hold", soft ? "pill-soft" : "", busy ? "is-charging" : "", p > 0 && p < 1 ? "is-holding" : "", p >= 1 || done ? "is-full" : "", className].filter(Boolean).join(" ")}
      style={{ "--hold": p } as CSSProperties}
      disabled={locked}
      aria-busy={busy || undefined}
      onPointerDown={(e) => { if (e.button !== 0) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); begin(); }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); begin(); } }}
      onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); release(); } }}
      onClick={press}
    >
      <span className="pill-hold-fill" aria-hidden="true" />
      <span className="pill-text" aria-live="polite">{label}</span>
      {!busy && <span className={`pill-chip${mark ? " is-mark" : ""}`} aria-hidden="true">{done || p >= 1 ? <Check /> : mark ? <b>{mark}</b> : <PillArrow />}</span>}
    </button>
  );
}
