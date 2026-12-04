"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { BOW, KNOT } from "../parts/mark-paths";

const SHOW_AFTER = 150, MIN_SHOWN = 700;

/**
 * The loading state for app screens: the whole screen blurs and the mark builds in a small card,
 * over and over, until the wait ends. Quick waits never flash it; once shown it stays long enough to read.
 */
export function Loading({ show, label }: { show: boolean; label: string }) {
  const [visible, setVisible] = useState(false);
  const [since, setSince] = useState(0);

  useEffect(() => {
    if (show) {
      const t = setTimeout(() => { setVisible(true); setSince(performance.now()); }, SHOW_AFTER);
      return () => clearTimeout(t);
    }
    const left = Math.max(0, MIN_SHOWN - (performance.now() - since));
    const t = setTimeout(() => setVisible(false), visible ? left : 0);
    return () => clearTimeout(t);
  }, [show, since, visible]);

  if (!visible || typeof document === "undefined") return null;
  return createPortal(
    <div className="ld" role="status" aria-live="polite">
      <div className="ld-card">
        <svg viewBox="0 40 1000 880" width="96" height="85" aria-hidden="true">
          <defs>
            <clipPath id="ld-l"><rect x="-200" y="-200" width="700" height="621" /></clipPath>
            <clipPath id="ld-r"><rect x="500" y="-200" width="700" height="621" /></clipPath>
            <clipPath id="ld-bl"><rect x="-200" y="419" width="700" height="800" /></clipPath>
            <clipPath id="ld-br"><rect x="500" y="419" width="700" height="800" /></clipPath>
          </defs>
          <g className="ld-loop is-l"><path d={BOW} fillRule="evenodd" clipPath="url(#ld-l)" /></g>
          <g className="ld-loop is-r"><path d={BOW} fillRule="evenodd" clipPath="url(#ld-r)" /></g>
          <g className="ld-leg"><path d={BOW} fillRule="evenodd" clipPath="url(#ld-bl)" /></g>
          <g className="ld-leg"><path d={BOW} fillRule="evenodd" clipPath="url(#ld-br)" /></g>
          <g className="ld-knot"><path d={KNOT} /></g>
        </svg>
        <p className="ld-label">{label}</p>
      </div>
    </div>,
    document.body,
  );
}
