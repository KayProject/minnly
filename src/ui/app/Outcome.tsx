"use client";
import { useEffect, useState, type ReactNode } from "react";
import "./status.css";

export type OutcomeTone = "ok" | "bad" | "done" | "wait";

/** The mark drawn on the white screen: a thin circle draws round, then a tick or an X draws in. */
function Drawn({ tone }: { tone: OutcomeTone }) {
  return (
    <svg className={`oc-mark is-${tone}`} viewBox="0 0 80 80" aria-hidden="true">
      <circle className="oc-ring" cx="40" cy="40" r="36" pathLength={1} />
      {tone === "bad" ? (
        <>
          <path className="oc-stroke" d="M28 28 L52 52" pathLength={1} />
          <path className="oc-stroke is-2" d="M52 28 L28 52" pathLength={1} />
        </>
      ) : tone === "wait" ? null : (
        <path className="oc-stroke" d="M25 41 L35 51 L56 30" pathLength={1} />
      )}
    </svg>
  );
}

/** Counts up to the amount once, from zero, keeping its decimals. Shows the final figure straight away with reduced motion. */
function CountUp({ value }: { value: string }) {
  const target = Number(value.replace(/[^0-9.]/g, ""));
  const decimals = value.includes(".") ? value.split(".")[1].length : 0;
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { queueMicrotask(() => setN(target)); return; }
    let raf = 0;
    const start = performance.now() + 350;
    const tick = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - start) / 700));
      setN(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return <p className="oc-amt" aria-label={`$${value}`}>${n.toFixed(decimals)}</p>;
}

/**
 * A whole white screen for how something ended: the drawn mark, the amount, one title and one line.
 * With `onClose`, a tap anywhere (or Escape) closes it; `actions` hold the one thing to do next.
 */
export function Outcome({ tone, title, body, amount, actions, onClose, children }: { tone: OutcomeTone; title: string; body?: ReactNode; amount?: string; actions?: ReactNode; onClose?: () => void; children?: ReactNode }) {
  useEffect(() => {
    if (!onClose) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className="ap" onClick={onClose}>
      <div className={`ap-panel oc is-${tone}`}>
        <div className="oc-mid" role={tone === "bad" ? "alert" : "status"}>
          <Drawn tone={tone} />
          {amount && <CountUp value={amount} />}
          <h1 className="oc-title">{title}</h1>
          {body && <div className="oc-body">{body}</div>}
          {children && <div className="oc-more" onClick={(e) => e.stopPropagation()}>{children}</div>}
        </div>
        {(actions || onClose) && (
          <div className="oc-foot">
            {actions && <div className="oc-actions" onClick={(e) => e.stopPropagation()}>{actions}</div>}
            {onClose && <button type="button" className="oc-tap" onClick={(e) => { e.stopPropagation(); onClose(); }}>Tap anywhere to close</button>}
          </div>
        )}
      </div>
    </div>
  );
}
