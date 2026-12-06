"use client";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { PillButton } from "@/ui/kit/PillButton";

const KEY = "minnly_cookie_notice";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const dismissed = () => localStorage.getItem(KEY) === "1";

/**
 * Shown once, on the landing page only: the dark card in the corner, but the page waits behind it until OK.
 * Escape doesn't close it and the page doesn't scroll. Minnly sets only the cookies it needs to work.
 */
export function CookieNotice() {
  const hidden = useSyncExternalStore(subscribe, dismissed, () => true);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (hidden || !d) return;
    if (!d.open) d.showModal();
    // The page behind stays still until this is answered, smooth scrolling included.
    const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
    const opts = { capture: true, passive: false };
    window.addEventListener("wheel", stop, opts);
    window.addEventListener("touchmove", stop, opts);
    return () => {
      window.removeEventListener("wheel", stop, opts);
      window.removeEventListener("touchmove", stop, opts);
    };
  }, [hidden]);
  if (hidden) return null;
  const agree = () => {
    localStorage.setItem(KEY, "1");
    ref.current?.close();
    listeners.forEach((l) => l());
  };
  return (
    <dialog ref={ref} className="notice" aria-label="Cookie notice" aria-describedby="notice-d" onCancel={(e) => e.preventDefault()}>
      <p id="notice-d">Minnly uses only the cookies it needs to keep you signed in and to hold your setup together while you start a budget. No tracking, no ads. <a href="/cookies">Cookie policy</a></p>
      <PillButton chip={false} autoFocus onClick={agree}>OK</PillButton>
    </dialog>
  );
}
