"use client";
import { PREVIEW } from "./preview";

let previewOn = false;
const supported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const registration = () => navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready);

function keyBytes(b64url: string) {
  const s = atob(b64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64url.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function send(method: "POST" | "DELETE", sub: PushSubscription) {
  const res = await fetch("/api/push", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
  if (!res.ok) throw new Error("push_save_failed");
}

/** Whether this browser gets Minnly's notifications now. */
export async function pushState(): Promise<"on" | "off" | "blocked" | "unsupported"> {
  if (PREVIEW) return previewOn ? "on" : "off";
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const reg = await navigator.serviceWorker.getRegistration("/sw.js");
  return (await reg?.pushManager.getSubscription()) ? "on" : "off";
}

/** Asks permission, subscribes this browser and saves it for the signed-in giver. */
export async function turnOnPush(): Promise<"on" | "blocked" | "unsupported"> {
  if (PREVIEW) return (previewOn = true), "on";
  if (!supported()) return "unsupported";
  const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
  if (permission !== "granted") return "blocked";
  const { key } = (await (await fetch("/api/push")).json()) as { key: string | null };
  if (!key) return "unsupported";
  const reg = await registration();
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
  await send("POST", sub);
  return "on";
}

export async function turnOffPush() {
  if (PREVIEW) return void (previewOn = false);
  if (!supported()) return;
  const sub = await (await navigator.serviceWorker.getRegistration("/sw.js"))?.pushManager.getSubscription();
  if (!sub) return;
  await send("DELETE", sub).catch(() => {});
  await sub.unsubscribe();
}
