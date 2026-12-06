"use client";
import { useSyncExternalStore, type MouseEvent } from "react";

export type Top = "dark" | "light";
const KEY = "minnly_top";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn); };
const current = (): Top => (document.documentElement.dataset.top === "light" ? "light" : "dark");

/** Runs before the page paints (inline in the layout), so the saved look never flashes the other one first. */
export const TOP_SCRIPT = `try{if(localStorage.getItem("${KEY}")==="light")document.documentElement.dataset.top="light"}catch(e){}`;

/**
 * Switches the top card between black (the default) and white. The new look spreads as a circle from the
 * button; going back to white pulls the black back into it along the same path.
 */
export function ThemeToggle() {
  const top = useSyncExternalStore(subscribe, current, () => "dark" as Top);

  function toggle(e: MouseEvent<HTMLButtonElement>) {
    const next: Top = current() === "dark" ? "light" : "dark";
    const root = document.documentElement;
    const apply = () => {
      if (next === "light") root.dataset.top = "light";
      else delete root.dataset.top;
      try { localStorage.setItem(KEY, next); } catch {}
      listeners.forEach((l) => l());
    };
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || still) return apply();
    const r = e.currentTarget.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const toDark = next === "dark";
    root.dataset.topSweep = toDark ? "in" : "out";
    const t = document.startViewTransition(apply);
    t.ready.then(() => {
      const path = [`circle(0px at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`];
      root.animate(
        { clipPath: toDark ? path : [...path].reverse() },
        { duration: 900, easing: "cubic-bezier(0.65, 0, 0.35, 1)", pseudoElement: toDark ? "::view-transition-new(root)" : "::view-transition-old(root)" },
      );
    });
    t.finished.finally(() => { delete root.dataset.topSweep; });
  }

  const dark = top === "dark";
  return (
    <button type="button" className="ap-theme" aria-label={dark ? "Switch to the white top" : "Switch to the black top"} onClick={toggle}>
      <span className="ap-theme-icon" key={top} aria-hidden="true">
        {dark ? (
          // Phosphor Sun, fill weight.
          <svg viewBox="0 0 256 256" fill="currentColor"><path d="M120,40V16a8,8,0,0,1,16,0V40a8,8,0,0,1-16,0Zm72,88a64,64,0,1,1-64-64A64.07,64.07,0,0,1,192,128ZM58.34,69.66A8,8,0,0,0,69.66,58.34l-16-16A8,8,0,0,0,42.34,53.66Zm0,116.68-16,16a8,8,0,0,0,11.32,11.32l16-16a8,8,0,0,0-11.32-11.32ZM192,72a8,8,0,0,0,5.66-2.34l16-16a8,8,0,0,0-11.32-11.32l-16,16A8,8,0,0,0,192,72Zm5.66,114.34a8,8,0,0,0-11.32,11.32l16,16a8,8,0,0,0,11.32-11.32ZM48,128a8,8,0,0,0-8-8H16a8,8,0,0,0,0,16H40A8,8,0,0,0,48,128Zm80,80a8,8,0,0,0-8,8v24a8,8,0,0,0,16,0V216A8,8,0,0,0,128,208Zm112-88H216a8,8,0,0,0,0,16h24a8,8,0,0,0,0-16Z" /></svg>
        ) : (
          // Phosphor Moon, fill weight.
          <svg viewBox="0 0 256 256" fill="currentColor"><path d="M235.54,150.21a104.84,104.84,0,0,1-37,52.91A104,104,0,0,1,32,120,103.09,103.09,0,0,1,52.88,57.48a104.84,104.84,0,0,1,52.91-37,8,8,0,0,1,10,10,88.08,88.08,0,0,0,109.8,109.8,8,8,0,0,1,10,10Z" /></svg>
        )}
      </span>
    </button>
  );
}
