"use client";
import { useSyncExternalStore } from "react";
import { PillButton } from "@/ui/kit/PillButton";

const KEY = "minnly_cookie_notice";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const dismissed = () => localStorage.getItem(KEY) === "1";

/** Minnly sets only cookies it needs to work, so this is a notice, not a consent choice. */
export function CookieNotice() {
  const hidden = useSyncExternalStore(subscribe, dismissed, () => true);
  if (hidden) return null;
  return (
    <div className="banner" role="region" aria-label="Cookie notice">
      <p style={{ margin: 0, flex: "1 1 240px" }} className="foot">
        Minnly uses only the cookies it needs to keep you signed in and to remember an age check. No tracking, no ads. <a href="/cookies">Cookie policy</a>
      </p>
      <PillButton
        chip={false}
        onClick={() => {
          localStorage.setItem(KEY, "1");
          listeners.forEach((l) => l());
        }}
      >
        OK
      </PillButton>
    </div>
  );
}
