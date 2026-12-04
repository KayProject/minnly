"use client";
import { useEffect, useRef, useState } from "react";
import { BOW, KNOT } from "../parts/mark-paths";

// The mark builds from its knot: the block lands, the loops swing open, the tails grow down.
// When the page is ready the knot fills the screen and wipes up off it.
const HOLD = 1.25, GROW = 0.6, WIPE = 0.5;
const KX = 500, KY = 420, KW = 96;
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const back = (t: number, s = 1.7) => { t = clamp(t) - 1; return t * t * ((s + 1) * t + s) + 1; };
const inCubic = (t: number) => clamp(t) ** 3;
const inOut = (t: number) => { t = clamp(t); return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; };

type Part = { clip: string; side: -1 | 1; kind: "loop" | "leg" };
const PARTS: Part[] = [
  { clip: "pl-loop-l", side: -1, kind: "loop" },
  { clip: "pl-loop-r", side: 1, kind: "loop" },
  { clip: "pl-leg-l", side: -1, kind: "leg" },
  { clip: "pl-leg-r", side: 1, kind: "leg" },
];

export function Preloader({ ready, onDone }: { ready: boolean; onDone?: () => void }) {
  const [done, setDone] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const frame = useRef<SVGGElement>(null);
  const parts = useRef<(SVGGElement | null)[]>([]);
  const knot = useRef<SVGGElement>(null);
  const readyRef = useRef(ready);
  const doneRef = useRef(onDone);
  useEffect(() => { readyRef.current = ready; doneRef.current = onDone; });

  useEffect(() => {
    document.documentElement.style.overflow = "hidden";
    const start = performance.now();
    let growAt = 0, raf = 0;
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      const k = (Math.min(window.innerWidth, window.innerHeight) * 0.28) / 1000;
      const ox = window.innerWidth / 2 - 500 * k, oy = window.innerHeight / 2 - 500 * k;
      frame.current?.setAttribute("transform", `translate(${ox} ${oy}) scale(${k})`);

      PARTS.forEach((p, i) => {
        const el = parts.current[i];
        if (!el) return;
        if (p.kind === "loop") {
          const u = back((t - 0.22) / 0.5, 1.5);
          const s = Math.max(0.0001, u);
          el.setAttribute("transform", `rotate(${p.side * -60 * (1 - u)} ${KX} ${KY}) translate(${KX} ${KY}) scale(${s}) translate(${-KX} ${-KY})`);
        } else {
          const u = back((t - 0.42) / 0.5, 1.2);
          el.setAttribute("transform", `translate(${KX} ${KY}) scale(1 ${Math.max(0.0001, u)}) translate(${-KX} ${-KY})`);
        }
      });

      let ks = back(t / 0.32, 2.4);
      if (t >= HOLD && readyRef.current && !growAt) growAt = now;
      if (growAt) {
        const u = (now - growAt) / 1000;
        const reach = (Math.hypot(window.innerWidth, window.innerHeight) / (KW * k)) * 1.3;
        ks = 1 + (reach - 1) * inCubic(u / GROW);
        if (root.current) {
          const w = inOut((u - GROW) / WIPE) * 100;
          root.current.style.clipPath = `inset(0 0 ${w}% 0)`;
        }
        if (u >= GROW + WIPE) { finish(); return; }
      }
      knot.current?.setAttribute("transform", `translate(${KX} ${KY}) scale(${Math.max(0.0001, ks)}) translate(${-KX} ${-KY})`);
      raf = requestAnimationFrame(tick);
    };
    const finish = () => {
      document.documentElement.style.overflow = "";
      setDone(true);
      doneRef.current?.();
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); document.documentElement.style.overflow = ""; };
  }, []);

  if (done) return null;
  return (
    <div className="preloader" ref={root} role="status" aria-label="Loading Minnly">
      <svg width="100%" height="100%" aria-hidden="true">
        <defs>
          <clipPath id="pl-loop-l"><rect x="-200" y="-200" width={KX + 200} height={KY + 201} /></clipPath>
          <clipPath id="pl-loop-r"><rect x={KX} y="-200" width="700" height={KY + 201} /></clipPath>
          <clipPath id="pl-leg-l"><rect x="-200" y={KY - 1} width={KX + 200} height="800" /></clipPath>
          <clipPath id="pl-leg-r"><rect x={KX} y={KY - 1} width="700" height="800" /></clipPath>
        </defs>
        <g ref={frame}>
          {PARTS.map((p, i) => (
            <g key={p.clip} ref={(el) => { parts.current[i] = el; }}>
              <path d={BOW} className="pl-bow" fillRule="evenodd" clipPath={`url(#${p.clip})`} />
            </g>
          ))}
          <g ref={knot}><path d={KNOT} className="pl-knot" /></g>
        </g>
      </svg>
    </div>
  );
}
