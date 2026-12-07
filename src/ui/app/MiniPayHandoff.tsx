"use client";
import { useState, useSyncExternalStore } from "react";
import { PillButton } from "@/ui/kit/PillButton";
import { previewAt } from "@/lib/preview";

const never = () => () => {};

/** True inside MiniPay's browser, where passkeys can't be made or used. Preview can force it with ?minipay. */
export function useInMiniPay() {
  return useSyncExternalStore(
    never,
    () => Boolean((window as Window & { ethereum?: { isMiniPay?: boolean } }).ethereum?.isMiniPay) || (previewAt() !== null && new URLSearchParams(location.search).has("minipay")),
    () => false,
  );
}

export const MINIPAY_SUB = "Your budget is opened with a passkey, and MiniPay can't use passkeys. Open Minnly in Chrome to carry on. You can still add money from MiniPay.";

/** Opens the same page in Chrome on Android; elsewhere, copies the link to paste into another browser. */
export function MiniPayActions({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);
  const url = typeof location === "undefined" ? path : new URL(path, location.origin).href;
  const android = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
  const intent = (() => {
    const u = new URL(url);
    return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(":", "")};package=com.android.chrome;end`;
  })();
  async function copy() {
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
  }
  return (
    <>
      {android && <PillButton onClick={() => { location.href = intent; }}>Open in Chrome</PillButton>}
      <PillButton chip={!android} className={android ? "pill-soft" : undefined} onClick={copy}>{copied ? "Link copied" : "Copy the link"}</PillButton>
    </>
  );
}
