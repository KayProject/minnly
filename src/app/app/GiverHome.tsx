"use client";
import { MINIPAY_SUB, MiniPayActions, useInMiniPay } from "@/ui/app/MiniPayHandoff";
/* eslint-disable @next/next/no-img-element -- small local gift pictures, no resizing needed */
import { useCallback, useEffect, useRef, useState } from "react";
import type { SerializedSession } from "@altananetwork/sdk";
import Link from "next/link";
import { PillButton } from "@/ui/kit/PillButton";
import { previewAt } from "@/lib/preview";
import { SelectMenu } from "@/ui/kit/SelectMenu";
import { GiftTicket } from "@/ui/app/GiftTicket";
import { Bell, ChartPieSlice, SignOut, UsersThree, Wallet } from "@phosphor-icons/react";
import { AppShell, HeroHead, StepNav, type MenuHead, type MenuItem } from "@/ui/app/AppShell";
import { Sheet } from "@/ui/app/Sheet";
import { HoldToSpeak } from "@/ui/app/HoldToSpeak";
import { Loading } from "@/ui/app/Loading";
import { HoldButton } from "@/ui/kit/HoldButton";
import { Alert, ToneBadge, useToast, type Tone } from "@/ui/app/Status";
import { Outcome, type OutcomeTone } from "@/ui/app/Outcome";
import { Keypad, KeypadAmount, pressKey } from "@/ui/app/Keypad";
import { AddMoney } from "@/ui/app/AddMoney";
import "./home.css";
import { recoverBudgetWallet, revokeBudget, signInMessage, signInWithPasskey } from "@/lib/budget/browser";
import { formatUsd } from "@/lib/gifts/split";
import { pushState, turnOffPush, turnOnPush } from "@/lib/pushClient";
import type { Parsed } from "@/lib/gifts/parse";

type Home = {
  giver: { name: string; wallet: string; balanceUnits: string | null };
  budget: { capUnits: string; spentUnits: string; expiresAt: string; revokedAt: string | null; pausedAt: string | null; session: SerializedSession } | null;
  people: { id: string; name: string; from_name: string | null; email: string | null; whatsapp: string | null }[];
  occasions: { id: string; kind: string; month: number; day: number; amount_units: string; message: string | null; person: string }[];
  gifts: { id: string; person: string; amount_units: string; message: string | null; status: string; due_at: string; failure: string | null; route: string | null; token: string | null; created_at?: string; delivery?: Partial<Record<"email" | "whatsapp", "sending" | "sent" | "failed" | "stopped">> | null; times?: Partial<Record<string, string>> | null }[];
  week: { sent: number; claimed: number; passed: number; returned: number };
};

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const STATUS: Record<string, string> = { scheduled: "Scheduled", sending: "Sending", waiting: "Waiting to be opened", claimed: "Opened", returned: "Came back", failed: "Not sent", passed: "Passed on" };
const ROUTE: Record<string, string> = { currency: "their own currency", bank: "naira to their bank", gold: "gold", dollars: "dollars", crypto: "crypto" };
const NEW = "__new";

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, { ...init, headers: { "content-type": "application/json" } });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? "error");
  return j as T;
}

const errText: Record<string, string> = {
  not_on_list: "Add this person to your list first.",
  over_cap: "That's more than your monthly limit.",
  budget_revoked: "Your budget is switched off.",
  budget_expired: "Your budget ends before that date.",
  contract_not_deployed: "Sending opens once Minnly's gift contract is live.",
  bad_amount: "Check the amount.",
  bad_date: "Check the date.",
  too_many_requests: "Too many tries in a short time. Wait a few minutes.",
  bad_origin: "Reload the page and try again.",
  no_from: "Add the name they know you by.",
  bad_email: "Check their email address.",
  bad_whatsapp: "Check their WhatsApp number. Include the country code, like +234.",
  nothing_heard: "Nothing was heard. Hold the button and speak a little louder.",
  no_audio: "Nothing was recorded. Hold the button while you speak.",
  too_long: "That was too long. Keep it under a minute.",
  no_voice: "Minnly couldn't hear that just now. Try again, or type it.",
};

export function GiverHome() {
  const inMiniPay = useInMiniPay();
  const [home, setHome] = useState<Home | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [ask, setAsk] = useState("");
  const [draft, setDraft] = useState<(Parsed & { personId: string; newName: string; fromName: string; email: string; whatsapp: string }) | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [view, setView] = useState<"home" | "write" | "amount" | "check" | "result" | "add">("home");
  // Picking a face: who it goes to, and the amount typed on the keypad so far.
  const [pick, setPick] = useState<string | null>(null);
  const [keys, setKeys] = useState("");
  const [sheet, setSheet] = useState<"gifts" | "budget" | "updates" | "people" | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; email: string; whatsapp: string; error: string | null } | null>(null);
  const [alert, setAlert] = useState<{ kind: "send"; gift: Home["gifts"][number] } | { kind: "off" } | { kind: "remove"; id: string; label: string } | null>(null);
  const [result, setResult] = useState<{ tone: OutcomeTone; title: string; body: string; amount?: string; giftId?: string; retry?: boolean } | null>(null);
  const [seen, setSeen] = useState<string[] | null>(null);
  const { toast, toastNode } = useToast();
  const [push, setPush] = useState<"on" | "off" | "blocked" | "unsupported">("off");
  useEffect(() => { pushState().then(setPush).catch(() => {}); }, []);
  async function togglePush() {
    try {
      if (push === "on") { await turnOffPush(); setPush("off"); toast("Notifications are off on this device."); return; }
      const s = await turnOnPush();
      setPush(s);
      toast(s === "on" ? "Notifications are on. Minnly tells you when a gift goes out, is opened or comes back."
        : s === "blocked" ? "Notifications are blocked for Minnly. Allow them in your browser settings, then try again."
        : "This browser can't show notifications. On iPhone, add Minnly to your Home Screen first.");
    } catch { toast("That didn't go through. Try again in a minute."); }
  }

  const load = useCallback(
    () =>
      fetch("/api/me").then(async (r) => {
        if (r.status === 401) setSignedOut(true);
        else setHome(await r.json());
      }),
    [],
  );
  useEffect(() => {
    fetch("/api/me").then(async (r) => {
      if (r.status === 401) setSignedOut(true);
      else setHome(await r.json());
    });
  }, []);

  // Straight after setup, /app?new opens the new-gift screen.
  useEffect(() => {
    if (home && new URLSearchParams(location.search).has("new")) queueMicrotask(() => setView("write"));
  }, [home]);

  // Updates already seen on this device.
  useEffect(() => {
    queueMicrotask(() => {
      try { setSeen(JSON.parse(localStorage.getItem("minnly.seen") ?? "[]")); } catch { setSeen([]); }
    });
  }, []);

  // Preview only: open a view, sheet, alert or result straight away.
  const jumped = useRef(false);
  useEffect(() => {
    const at = previewAt();
    if (!at || !home || jumped.current) return;
    jumped.current = true;
    queueMicrotask(() => {
      if (at === "write") setView("write");
      else if (at === "amount") { setPick(home.people[0]?.id ?? null); setKeys("15"); setView("amount"); }
      else if (at === "gifts" || at === "budget" || at === "updates") setSheet(at);
      else if (at === "add") setView("add");
      else if (at === "empty") setHome({ ...home, gifts: [], week: { sent: 0, claimed: 0, passed: 0, returned: 0 } });
      else if (at === "alert-send") setAlert({ kind: "send", gift: home.gifts.find((g) => g.status === "scheduled") ?? home.gifts[0] });
      else if (at === "alert-off") setAlert({ kind: "off" });
      else if (at === "saved") { setResult({ tone: "ok", amount: "15", title: "Saved for Chidi", body: "Minnly sends it on Tuesday 9 December. You'll see it under Updates when they open it." }); setView("result"); }
      else if (at === "sent") { setResult({ tone: "ok", amount: "20", title: "Sent to Tolu", body: "Share the link with Tolu in a private message. Only someone with the link can open it.", giftId: "a" }); setView("result"); }
      else if (at === "failed") { setResult({ tone: "bad", amount: "15", title: "Not sent", body: "Something went wrong on our side. Your money hasn't moved. Try again in a minute." }); setView("result"); }
      else if (at === "off") { setResult({ tone: "done", title: "Minnly is off", body: "Minnly's key is cancelled, so no gifts can go out. Your money stays in your wallet." }); setView("result"); }
      else if (at === "check") {
        const text = "Send Chidi $15 on Saturday for his new job";
        setAsk(text);
        api<Parsed>("/api/parse", { method: "POST", body: JSON.stringify({ text }) }).then(toDraft);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home]);

  async function signInHere() {
    setBusy("signin");
    setMsg(null);
    try {
      await signInWithPasskey();
      setSignedOut(false);
      await load();
    } catch (e) {
      setMsg(signInMessage(e));
    } finally {
      setBusy(null);
    }
  }

  if (signedOut)
    return (
      <AppShell
        hero={<HeroHead title={inMiniPay ? "Open Minnly in Chrome" : "Your gifts"} sub={inMiniPay ? MINIPAY_SUB : "Sign in with the fingerprint or face you used to set up. On a computer, your phone can confirm it."} />}
        actions={
          inMiniPay ? <MiniPayActions path="/app" /> : <>
            <PillButton className={busy === "signin" ? "is-charging" : undefined} disabled={busy === "signin"} onClick={signInHere}>{busy === "signin" ? "Waiting for your phone" : "Sign in"}</PillButton>
            <Link className="pill pill-solid pill-bare pill-soft" href="/start"><span className="pill-text">Start a budget</span></Link>
          </>
        }
      >
        <img className="ap-gift-top" src="/gift/closed-sm.webp" alt="" width={160} height={160} />
        {msg && <p className="ap-error" role="alert">{msg}</p>}
      </AppShell>
    );
  if (!home) return <AppShell gift="none"><Loading show label="Getting your gifts" /></AppShell>;

  const b = home.budget;
  const left = b ? BigInt(b.capUnits) - BigInt(b.spentUnits) : 0n;

  function toDraft(p: Parsed) {
    const match = home!.people.find((x) => x.name.toLowerCase() === (p.person ?? "").toLowerCase());
    setDraft({ ...p, personId: match?.id ?? (p.person ? NEW : ""), newName: match ? "" : p.person ?? "", fromName: match?.from_name ?? "", email: match?.email ?? "", whatsapp: match?.whatsapp ?? "" });
    setView("check");
  }

  async function heard(audio: Blob) {
    setMsg(null);
    setBusy("read");
    try {
      const form = new FormData();
      form.append("audio", audio, "speech");
      const r = await fetch("/api/voice", { method: "POST", body: form });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "no_voice");
      setAsk(j.heard);
      toDraft(j.parsed);
    } catch (e) {
      setMsg(errText[(e as Error).message] ?? errText.no_voice);
    } finally {
      setBusy(null);
    }
  }

  async function read() {
    setMsg(null);
    setBusy("read");
    try {
      toDraft(await api<Parsed>("/api/parse", { method: "POST", body: JSON.stringify({ text: ask }) }));
    } catch (e) {
      setMsg(errText[(e as Error).message] ?? "Minnly couldn't read that. Say who it's for, how much and which day.");
    } finally {
      setBusy(null);
    }
  }

  const nameOf = (personId: string, newName: string) => (personId === NEW ? newName : home!.people.find((p) => p.id === personId)?.name ?? "them");
  const longDay = (d: string) => new Date(d).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const showResult = (r: NonNullable<typeof result>) => { setResult(r); setView("result"); };

  async function confirm() {
    if (!draft) return;
    setBusy("confirm");
    setMsg(null);
    try {
      let personId = draft.personId;
      if (personId === NEW) personId = (await api<{ id: string }>("/api/people", { method: "POST", body: JSON.stringify({ name: draft.newName, fromName: draft.fromName }) })).id;
      if (draft.repeat === "yearly") {
        await api("/api/occasions", { method: "POST", body: JSON.stringify({ personId, kind: draft.occasion ?? "occasion", date: draft.date, amount: draft.amount, message: draft.message }) });
      }
      const g = await api<{ id: string; due_at: string }>("/api/gifts", { method: "POST", body: JSON.stringify({ personId, amount: draft.amount, dueDate: draft.date, message: draft.message, fromName: draft.fromName, email: draft.email.trim() || null, whatsapp: draft.whatsapp.trim() || null }) });
      const who = nameOf(draft.personId, draft.newName);
      const amt = draft.amount;
      const yearly = draft.repeat === "yearly";
      setDraft(null);
      setAsk("");
      if (new Date(g.due_at) <= new Date()) await sendNow(g.id, who, amt ?? "");
      else showResult({ tone: "ok", amount: amt ?? undefined, title: `Saved for ${who}`, body: `Minnly sends it on ${longDay(g.due_at)}.${yearly ? " It goes again on the same day every year." : ""} You'll see it under Updates when they open it.` });
      await load();
    } catch (e) {
      showResult({ tone: "bad", amount: draft.amount ?? undefined, title: "Not saved", body: `${errText[(e as Error).message] ?? "Something went wrong on our side."} Nothing was sent.`, retry: true });
    } finally {
      setBusy(null);
    }
  }

  async function sendNow(id: string, who: string, amt: string) {
    setBusy(id);
    setMsg(null);
    try {
      const r = await api<{ status: string; link?: string; failure?: string; emailed?: boolean }>(`/api/gifts/${id}/send`, { method: "POST" });
      if (r.link) showResult({ tone: "ok", amount: amt, title: `Sent to ${who}`, body: r.emailed ? `Minnly emailed ${who} the link. You can share it too.` : `Share the link with ${who} in a private message. Only someone with the link can open it.`, giftId: id });
      else showResult({ tone: "bad", amount: amt, title: "Not sent", body: `${errText[r.failure ?? ""] ?? "Try again in a minute."} Your money hasn't moved.` });
      await load();
    } catch (e) {
      showResult({ tone: "bad", amount: amt, title: "Not sent", body: `${errText[(e as Error).message] ?? "Something went wrong on our side."} Your money hasn't moved.` });
    } finally {
      setBusy(null);
      setAlert(null);
    }
  }

  async function share(link: string) {
    if (navigator.share) await navigator.share({ title: "A gift for you", url: link }).catch(() => {});
    else {
      await navigator.clipboard.writeText(link);
      toast("Link copied. Send it in a private message.");
    }
  }

  async function copyLink(id: string) {
    const { link } = await api<{ link: string }>(`/api/gifts/${id}/link`);
    await share(link);
  }

  /** Pausing holds gifts in Minnly; nothing is signed, so it is free both ways. */
  async function savePerson() {
    if (!editing) return;
    setBusy("person");
    try {
      await api(`/api/people/${editing.id}`, { method: "PATCH", body: JSON.stringify({ email: editing.email.trim() || null, whatsapp: editing.whatsapp.trim() || null }) });
      setEditing(null);
      toast("Saved. Their next gift goes to the new details.");
      await load();
    } catch (e) {
      setEditing({ ...editing, error: errText[(e as Error).message] ?? "That didn't save. Try again in a minute." });
    } finally {
      setBusy(null);
    }
  }

  async function setPaused(paused: boolean) {
    setBusy("pause");
    try {
      await api("/api/budget/pause", { method: "POST", body: JSON.stringify({ paused }) });
      setSheet(null);
      setAlert(null);
      toast(paused ? "Minnly is paused. Your gifts wait until you turn it back on." : "Minnly is back on.");
      await load();
    } catch {
      toast("That didn't go through. Try again in a minute.");
    } finally {
      setBusy(null);
    }
  }

  async function switchOff() {
    if (!b) return;
    setBusy("revoke");
    setMsg(null);
    try {
      const wallet = await recoverBudgetWallet();
      if (wallet.address.toLowerCase() !== home!.giver.wallet.toLowerCase()) throw new Error("other_wallet");
      const tx = await revokeBudget(wallet, b.session);
      await api("/api/budget/revoked", { method: "POST", body: JSON.stringify({ tx }) });
      setAlert(null);
      setSheet(null);
      showResult({ tone: "done", title: "Minnly is off", body: "Minnly's key is cancelled, so no gifts can go out. Your money stays in your wallet." });
      await load();
    } catch (e) {
      const m = (e as Error & { name?: string });
      setMsg(m.message === "other_wallet" ? "That passkey opens a different wallet. Use the one you set Minnly up with."
        : m.name === "NotAllowedError" ? "Cancelled. Minnly is still on."
        : m.message === "revoke_failed" || m.message === "revoke_not_onchain" ? "It didn't go through on Celo, so Minnly is still on. Try again in a minute."
        : "Minnly is still on. Try again in a minute.");
    } finally {
      setBusy(null);
    }
  }

  const people = [...home.people.map((p) => ({ value: p.id, label: p.name })), { value: NEW, label: "Someone new", dividerBefore: true }];
  const date = (d: string, opts: Intl.DateTimeFormatOptions) => new Date(d).toLocaleDateString(undefined, opts);
  const balance = home.giver.balanceUnits ? formatUsd(BigInt(home.giver.balanceUnits)) : "0.00";
  const menu: MenuItem[] = [
    { label: "Add money", icon: <Wallet weight="fill" />, onClick: () => setView("add") },
    { label: "Your budget", icon: <ChartPieSlice weight="fill" />, onClick: () => setSheet("budget") },
    { label: "Your people", icon: <UsersThree weight="fill" />, onClick: () => { setEditing(null); setSheet("people"); } },
    { label: "Notifications", icon: <Bell weight="fill" />, on: push === "on", onClick: togglePush },
    { label: "Sign out", icon: <SignOut weight="fill" />, dividerBefore: true, onClick: async () => { await fetch("/api/auth/signout", { method: "POST" }); location.href = "/"; } },
  ];
  const menuHead: MenuHead = { title: `$${balance}`, sub: "In your gift budget", pic: "/gift/closed-sm.webp" };
  const choosePerson = (v: string) => { const p = home.people.find((x) => x.id === v); setDraft({ ...draft!, personId: v, fromName: p?.from_name ?? draft!.fromName, email: p?.email ?? "", whatsapp: p?.whatsapp ?? "" }); };
  const ini = (opened = false) => <img className="hm-ini is-pic" src={opened ? "/gift/open-sm.webp" : "/gift/closed-sm.webp"} alt="" width={40} height={40} />;
  const usd = (u: string) => formatUsd(BigInt(u)).replace(/\.00$/, "");

  /** How the link reached them: "Emailed and sent on WhatsApp", or a nudge to share it when nothing went out. */
  const deliveryLine = (g: Home["gifts"][number]) => {
    const d = g.delivery ?? {};
    const went = [d.email === "sent" && "Emailed", d.whatsapp === "sent" && (d.email === "sent" ? "sent on WhatsApp" : "Sent on WhatsApp")].filter(Boolean);
    if (went.length) return { text: `${went.join(" and ")} to ${g.person}`, bad: false };
    if (d.email === "failed" || d.whatsapp === "failed") return { text: `We couldn't reach ${g.person} yet. Share the link with them.`, bad: true };
    if (d.email === "stopped" || d.whatsapp === "stopped") return { text: `${g.person} turned off Minnly messages. Share the link with them.`, bad: true };
    return null;
  };
  const giftCard = (g: Home["gifts"][number]) => (
    <li className="hm-card" key={g.id}>
      <button type="button" className="hm-card-row hm-card-open" aria-haspopup="dialog" onClick={() => { setSheet(null); setTicket(g.id); }}>
        {ini(g.status === "claimed" || g.status === "passed")}
        <span className="hm-card-t">
          <strong>{g.person}</strong>
          <span className="ap-row-s">
            {date(g.due_at, { day: "numeric", month: "short" })} · <span className={`ap-tag is-${g.status}`}>{STATUS[g.status] ?? g.status}{g.route ? ` as ${ROUTE[g.route] ?? g.route}` : ""}</span>
          </span>
        </span>
        <span className="hm-card-v">${usd(g.amount_units)}</span>
      </button>
      {g.status === "waiting" && deliveryLine(g) && <p className={`hm-card-note${deliveryLine(g)!.bad ? " is-bad" : ""}`}>{deliveryLine(g)!.text}</p>}
      {g.status === "scheduled" && !b?.revokedAt && !b?.pausedAt && <div className="hm-card-act"><button type="button" onClick={() => { setSheet(null); setAlert({ kind: "send", gift: g }); }}>Send now</button></div>}
      {g.status === "waiting" && <div className="hm-card-act"><button type="button" className="is-main" onClick={() => copyLink(g.id)}>Share link</button></div>}
    </li>
  );
  const speak = (round: boolean) => (
    <HoldToSpeak round={round} label={round ? "Hold to say a gift" : "Hold to say it instead"} onAudio={heard} onError={setMsg} disabled={busy === "read"} />
  );

  // Updates: every gift that was opened, passed on, came back or failed. Seen ones are remembered on this device.
  const UPDATE: Record<string, { tone: Tone; text: (g: Home["gifts"][number]) => string }> = {
    claimed: { tone: "ok", text: (g) => `${g.person} opened your $${usd(g.amount_units)} gift${g.route ? ` and chose ${ROUTE[g.route] ?? g.route}` : ""}.` },
    passed: { tone: "info", text: (g) => `${g.person} passed your $${usd(g.amount_units)} gift on to someone else.` },
    returned: { tone: "off", text: (g) => `${g.person} didn't open your $${usd(g.amount_units)} gift in time, so it came back to you.` },
    failed: { tone: "bad", text: (g) => `Your $${usd(g.amount_units)} gift to ${g.person} wasn't sent. Your money hasn't moved.` },
    waiting: { tone: "wait", text: (g) => `Your $${usd(g.amount_units)} gift to ${g.person} is waiting to be opened.` },
  };
  const updates = home.gifts.filter((g) => UPDATE[g.status]).map((g) => ({ g, key: `${g.id}:${g.status}`, ...UPDATE[g.status] }));
  const unseen = seen !== null && updates.some((u) => !seen.includes(u.key));
  function openUpdates() {
    setSheet("updates");
    const keys = updates.map((u) => u.key);
    try { localStorage.setItem("minnly.seen", JSON.stringify(keys)); } catch {}
    // Keep the bold "new" lines while the sheet is open; the dot clears when it closes.
    setTimeout(() => setSeen(keys), 400);
  }
  const bell = (
    <button type="button" className="hm-bell" aria-label={unseen ? "Updates, new" : "Updates"} aria-haspopup="dialog" onClick={openUpdates}>
      {/* Remix Icon. */}
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 17H22V19H2V17H4V10C4 5.58172 7.58172 2 12 2C16.4183 2 20 5.58172 20 10V17ZM9 21H15V23H9V21Z" /></svg>
      {unseen && <i />}
    </button>
  );

  const alerts = (
    <>
      <Alert open={alert?.kind === "send"} busy={busy !== null} onClose={() => setAlert(null)} tone="info"
        title={alert?.kind === "send" ? `Send $${usd(alert.gift.amount_units)} to ${alert.gift.person} now?` : ""}
        actions={alert?.kind === "send" && (
          <>
            <HoldButton busy={busy === alert.gift.id} busyLabel="Sending" onConfirm={() => sendNow(alert.gift.id, alert.gift.person, usd(alert.gift.amount_units))}>Hold to send now</HoldButton>
            <PillButton chip={false} className="pill-soft" disabled={busy !== null} onClick={() => setAlert(null)}>Keep it for {date(alert.gift.due_at, { day: "numeric", month: "short" })}</PillButton>
          </>
        )}>
        <p>It goes out straight away instead of on the day you picked. You&apos;ll get a link to share with them.</p>
      </Alert>
      <Alert open={alert?.kind === "off"} busy={busy === "revoke"} onClose={() => { setAlert(null); setMsg(null); }} tone="off" title="Turn Minnly off completely?"
        actions={
          <>
            <HoldButton busy={busy === "revoke"} busyLabel="Confirm on your phone" onConfirm={switchOff}>Hold to turn off</HoldButton>
            {b && !b.pausedAt
              ? <PillButton chip={false} className="pill-soft" disabled={busy !== null} onClick={() => setPaused(true)}>Pause instead</PillButton>
              : <PillButton chip={false} className="pill-soft" disabled={busy === "revoke"} onClick={() => { setAlert(null); setMsg(null); }}>Keep it as it is</PillButton>}
          </>
        }>
        <p>This cancels Minnly&apos;s key on Celo and the gifts you&apos;ve scheduled. Your money stays in your wallet.</p>
        <p><b>Turning Minnly back on later costs $0.50</b> for a new key. Pausing costs nothing and keeps your gifts.</p>
        {msg && <p className="ap-error" role="alert">{msg}</p>}
      </Alert>
      <Alert open={alert?.kind === "remove"} onClose={() => setAlert(null)} tone="info" title={alert?.kind === "remove" ? `Stop ${alert.label}?` : ""}
        actions={
          <>
            <PillButton chip={false} onClick={async () => { if (alert?.kind !== "remove") return; await api(`/api/occasions/${alert.id}`, { method: "DELETE" }); setAlert(null); toast("Removed"); load(); }}>Stop it</PillButton>
            <PillButton chip={false} className="pill-soft" onClick={() => setAlert(null)}>Keep it</PillButton>
          </>
        }>
        <p>Gifts already scheduled still go out. Nothing new is made for this day.</p>
      </Alert>
      {toastNode}
    </>
  );

  if (view === "result" && result)
    return (
      <>
        <Outcome tone={result.tone} amount={result.amount} title={result.title} body={result.body}
          onClose={() => setView("home")}
          actions={result.giftId
            ? <PillButton onClick={() => copyLink(result.giftId!)}>Share link</PillButton>
            : result.retry ? <PillButton onClick={() => setView(draft ? "check" : "write")}>Try again</PillButton> : undefined} />
        {alerts}
      </>
    );

  if (view === "add")
    return (
      <AddMoney address={home.giver.wallet} hint={`Your balance is $${balance}`} menu={menu}
        onClose={() => setView("home")} onAdded={() => { load(); setView("home"); }} />
    );

  const picked = home.people.find((p) => p.id === pick);
  if (view === "amount" && picked) {
    const n = Number(keys || "0");
    const over = n * 1e6 > Number(left);
    const press = (k: string) => setKeys((v) => pressKey(v, k));
    const go = () => {
      const today = new Date();
      const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      setDraft({ person: picked.name, amount: String(n), date: iso, message: null, occasion: null, repeat: "once", unknown: [], personId: picked.id, newName: "", fromName: picked.from_name ?? "", email: picked.email ?? "", whatsapp: picked.whatsapp ?? "" });
      setView("check");
    };
    const leftText = `$${formatUsd(left > 0n ? left : 0n)}`;
    return (
      <AppShell gift="none" step="amount" menu={menu} menuHead={menuHead}
        nav={<StepNav label="New gift" n={1} total={2} onBack={() => setView("home")} />}
        hero={
          <div className="kp-hero">
            <span className="kp-to">{ini()}To {picked.name}</span>
            <KeypadAmount keys={keys} />
            <p className={`kp-left${over ? " is-over" : ""}`}>{over ? `More than the ${leftText} you have left this month` : `${leftText} left this month`}</p>
          </div>
        }
        actions={<PillButton disabled={!n || over} onClick={go}>Continue</PillButton>}>
        <Keypad onPress={press} />
        {alerts}
      </AppShell>
    );
  }

  if (view === "write")
    return (
      <AppShell gift="none" step="write" menu={menu} menuHead={menuHead} hero={<HeroHead title="Who and when?" sub="Say it the way you would to a friend." />}
        nav={<StepNav label="New gift" n={1} total={2} onBack={() => { setMsg(null); setView("home"); }} />}
        actions={<PillButton type="submit" form="ask-form" disabled={!ask.trim() || busy === "read"} className={busy === "read" ? "is-charging" : undefined}>{busy === "read" ? "Reading" : "Continue"}</PillButton>}>
        <form id="ask-form" onSubmit={(e) => { e.preventDefault(); read(); }} className="ap-group">
          <label className="ap-label" htmlFor="ask">Your gift</label>
          <textarea id="ask" className="ap-input" value={ask} maxLength={500} onChange={(e) => setAsk(e.target.value)} placeholder={'Send Tolu $20 for her birthday on Friday "Happy birthday, sis"'} />
        </form>
        {speak(false)}
        {msg && <p className="ap-note" role="status">{msg}</p>}
        {alerts}
      </AppShell>
    );

  if (view === "check" && draft) {
    // Compare calendar days as text (YYYY-MM-DD, local), so time zones can't tip today into tomorrow.
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const now = draft.date ? draft.date <= today : false;
    return (
      <AppShell gift="none" step="check" menu={menu} menuHead={menuHead} hero={<HeroHead title="Check it before it goes" sub={now ? "It goes out as soon as you confirm." : "Minnly sends it on the day you picked."} />}
        nav={<StepNav label="New gift" n={2} total={2} disabled={busy === "confirm"} onBack={() => { setMsg(null); setView(pick && draft.personId === pick ? "amount" : "write"); }} />}
        actions={<HoldButton busy={busy === "confirm" || (busy !== null && busy !== "read")} busyLabel={now ? "Sending your gift" : "Saving your gift"} disabled={!draft.personId || !draft.amount || !draft.date || !draft.fromName.trim()} onConfirm={confirm}>{now ? "Hold to send it" : "Hold to save it"}</HoldButton>}>
        <form id="check-form" className="ap-group hm-check" onSubmit={(e) => e.preventDefault()} aria-label="Check the gift">
          <div className="hm-pair">
            <div className="ap-group">
              <span className="ap-label">To</span>
              <SelectMenu label="Person" value={draft.personId} options={people} onChange={choosePerson} placeholder="Choose someone" />
            </div>
            <div className="ap-group">
              <label className="ap-label" htmlFor="amt">Amount</label>
              <div className="hm-usd"><span aria-hidden="true">$</span><input id="amt" className="ap-input" inputMode="decimal" required value={draft.amount ?? ""} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} /></div>
            </div>
          </div>
          {draft.personId === NEW && (
            <label className="ap-group"><span className="ap-label">Their name</span><input className="ap-input" required value={draft.newName} onChange={(e) => setDraft({ ...draft, newName: e.target.value })} /></label>
          )}
          <div className="hm-pair is-even">
            <label className="ap-group"><span className="ap-label">They know you as</span><input className="ap-input" required maxLength={40} placeholder="Mum, Uncle Seun" value={draft.fromName} onChange={(e) => setDraft({ ...draft, fromName: e.target.value })} /></label>
            <label className="ap-group"><span className="ap-label">Day</span><input className="ap-input" type="date" required value={draft.date ?? ""} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></label>
          </div>
          <div className="ap-group">
            <label className="ap-label" htmlFor="their-email">Their email</label>
            <input id="their-email" className="ap-input" type="email" inputMode="email" autoComplete="off" required maxLength={254} value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
            <label className="ap-label" htmlFor="their-wa">Their WhatsApp number</label>
            <input id="their-wa" className="ap-input" type="tel" inputMode="tel" autoComplete="off" required maxLength={20} placeholder="+234 801 234 5678" value={draft.whatsapp} onChange={(e) => setDraft({ ...draft, whatsapp: e.target.value })} />
            <p className="ap-hint">Minnly sends them the gift on the day, not before.</p>
          </div>
          <label className="ap-group"><span className="ap-label">Message</span><textarea className="ap-input hm-msg" maxLength={280} value={draft.message ?? ""} onChange={(e) => setDraft({ ...draft, message: e.target.value })} /></label>
          <label className="ap-check">
            <input type="checkbox" checked={draft.repeat === "yearly"} onChange={(e) => setDraft({ ...draft, repeat: e.target.checked ? "yearly" : "once" })} />
            <span>Send this every year</span>
          </label>
        </form>
        {msg && <p className="ap-note" role="status">{msg}</p>}
        {alerts}
      </AppShell>
    );
  }

  const latest = home.gifts.slice(0, 3);
  const [whole, cents] = formatUsd(left > 0n ? left : 0n).split(".");
  const cap = b ? BigInt(b.capUnits) : 0n;
  const low = cap > 0n && left * 5n < cap;
  const w = home.week;
  const hero = (
    <>
      <div className="hm-hero">
        <p className="hm-hi">{b?.revokedAt ? "Minnly is switched off" : b?.pausedAt ? "Minnly is paused" : "Left to give this month"}</p>
        <p className="hm-amt" aria-label={`$${whole}.${cents}`}><span>$</span><b>{whole}</b><small>.{cents}</small></p>
      </div>
      <span className={`hm-seam${b?.revokedAt || b?.pausedAt ? " is-off" : low ? " is-low" : ""}`}><i aria-hidden="true" />{b?.revokedAt ? "No gifts going out" : b?.pausedAt ? "Gifts on hold" : `of $${b ? usd(b.capUnits) : "0"} a month`}</span>
    </>
  );
  return (
    <AppShell gift="none" step="home" menu={menu} menuHead={menuHead} end={bell} hero={hero} band
      actions={b?.revokedAt
        ? <Link className="pill pill-solid" href="/start"><span className="pill-text">Set Minnly up again</span></Link>
        : b?.pausedAt
        ? <PillButton className={busy === "pause" ? "is-charging" : undefined} disabled={busy !== null} onClick={() => setPaused(false)}>{busy === "pause" ? "Turning it back on" : "Turn Minnly back on"}</PillButton>
        : <><PillButton onClick={() => { setMsg(null); setPick(null); setView("write"); }}>Send a gift</PillButton>{speak(true)}</>}>
      {msg && <p className="ap-note" role="status">{msg}</p>}

      <div className="hm-pairs">
        <section className="hm-sec" aria-labelledby="again-h">
          <div className="hm-sec-h"><h2 id="again-h">Send again</h2></div>
          <div className="hm-faces">
            {home.people.slice(0, 3).map((p) => (
              <button key={p.id} type="button" className="hm-face" disabled={!!b?.revokedAt || !!b?.pausedAt} onClick={() => { setPick(p.id); setKeys(""); setMsg(null); setView("amount"); }}>
                {ini()}<small>{p.name}</small>
              </button>
            ))}
            <button type="button" className="hm-face" aria-label="Send to someone new" disabled={!!b?.revokedAt || !!b?.pausedAt} onClick={() => { setPick(null); setAsk(""); setView("write"); }}>
              {/* Remix Icon. */}
              <span className="hm-ini is-add" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 11V5H13V11H19V13H13V19H11V13H5V11H11Z" /></svg></span>
              <small>New</small>
            </button>
          </div>
        </section>
        <section className="hm-sec" aria-labelledby="week-h">
          <div className="hm-sec-h"><h2 id="week-h">This week</h2></div>
          <div className="hm-wk">
            <div className="hm-wk-top"><b>{w.sent}</b><span>{w.sent === 1 ? "gift sent" : "gifts sent"}</span></div>
            <dl>
              <div><dt>Opened</dt><dd>{w.claimed}</dd></div>
              <div><dt>Passed</dt><dd>{w.passed}</dd></div>
              <div><dt>Back</dt><dd>{w.returned}</dd></div>
            </dl>
          </div>
        </section>
      </div>

      <section className="hm-sec" aria-labelledby="gifts-h">
        <div className="hm-sec-h">
          <h2 id="gifts-h">Gifts</h2>
          {home.gifts.length > latest.length && (
            <button type="button" className="hm-all" aria-haspopup="dialog" onClick={() => setSheet("gifts")}>
              See all {home.gifts.length}
              {/* Remix Icon. */}
              <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M16.1716 10.9999L10.8076 5.63589L12.2218 4.22168L20 11.9999L12.2218 19.778L10.8076 18.3638L16.1716 12.9999H4V10.9999H16.1716Z" /></svg>
            </button>
          )}
        </div>
        {home.gifts.length === 0 ? (
          <div className="hm-empty">
            <img src="/gift/closed-sm.webp" alt="" width={72} height={72} />
            <b>No gifts yet</b>
            <span>Tap Send a gift, or hold the microphone and say who it&apos;s for.</span>
          </div>
        ) : <ul className="hm-cards">{latest.map(giftCard)}</ul>}
      </section>

      <Sheet open={ticket !== null} onClose={() => setTicket(null)} title="Gift" hideTitle>
        {(() => {
          const g = home.gifts.find((x) => x.id === ticket);
          return g ? <GiftTicket gift={g} link={async () => (await api<{ link: string }>(`/api/gifts/${g.id}/link`)).link} /> : null;
        })()}
      </Sheet>
      <Sheet open={sheet === "gifts"} onClose={() => setSheet(null)} title="Gifts">
        <ul className="hm-cards">{home.gifts.map(giftCard)}</ul>
      </Sheet>

      <Sheet open={sheet === "updates"} onClose={() => setSheet(null)} title="Updates">
        {updates.length === 0 ? <p className="ap-quiet">When someone opens a gift, passes it on, or one comes back, it shows up here.</p> : (
          <ul className="hm-ups">
            {updates.map((u) => (
              <li key={u.key} className={seen && !seen.includes(u.key) ? "is-new" : undefined}>
                <ToneBadge tone={u.tone} size="sm" />
                <p>{u.text(u.g)}<small>{date(u.g.due_at, { day: "numeric", month: "short" })}</small></p>
              </li>
            ))}
          </ul>
        )}
      </Sheet>

      <Sheet open={sheet === "people"} onClose={() => { setSheet(null); setEditing(null); }} title="Your people">
        {home.people.length === 0 ? <p className="ap-hint">People you send gifts to show up here.</p> : (
          <ul className="ap-rows">
            {home.people.map((p) => editing?.id === p.id ? (
              <li className="ap-row hm-edit" key={p.id}>
                <form className="hm-edit-f" onSubmit={(e) => { e.preventDefault(); savePerson(); }}>
                  <strong>{p.name}</strong>
                  <label className="ap-group"><span className="ap-label">Email</span><input className="ap-input" type="email" inputMode="email" autoComplete="off" maxLength={254} value={editing.email} onChange={(e) => setEditing({ ...editing, email: e.target.value, error: null })} /></label>
                  <label className="ap-group"><span className="ap-label">WhatsApp number</span><input className="ap-input" type="tel" inputMode="tel" autoComplete="off" maxLength={20} placeholder="+234 801 234 5678" value={editing.whatsapp} onChange={(e) => setEditing({ ...editing, whatsapp: e.target.value, error: null })} /></label>
                  {editing.error && <p className="ap-hint is-bad" role="alert">{editing.error}</p>}
                  <div className="hm-edit-b">
                    <button type="button" className="ap-mini" onClick={() => setEditing(null)}>Cancel</button>
                    <button type="submit" className="ap-mini is-main" disabled={busy !== null}>{busy === "person" ? "Saving" : "Save"}</button>
                  </div>
                </form>
              </li>
            ) : (
              <li className="ap-row" key={p.id}>
                <span className="ap-row-t"><strong>{p.name}</strong><span className="ap-row-s">{[p.email, p.whatsapp && `+${p.whatsapp}`].filter(Boolean).join(" · ") || "No email or WhatsApp yet"}</span></span>
                <button type="button" className="ap-mini" onClick={() => setEditing({ id: p.id, email: p.email ?? "", whatsapp: p.whatsapp ? `+${p.whatsapp}` : "", error: null })}>Edit</button>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
      <Sheet open={sheet === "budget"} onClose={() => setSheet(null)} title="Your budget">
        <ul className="ap-rows">
          <li className="ap-row"><span className="ap-row-t">Your balance</span><span className="ap-row-v">${balance}</span></li>
          <li className="ap-row"><span className="ap-row-t">Monthly limit</span><span className="ap-row-v">${b ? formatUsd(BigInt(b.capUnits)) : "0"}</span></li>
          <li className="ap-row"><span className="ap-row-t">Runs until</span><span className="ap-row-v">{!b ? "Not set up" : new Date(b.expiresAt).getFullYear() - new Date().getFullYear() > 40 ? "You switch it off" : date(b.expiresAt, { day: "numeric", month: "short", year: "numeric" })}</span></li>
        </ul>
        {home.occasions.length > 0 && (
          <section className="ap-group" aria-labelledby="yearly-h">
            <h3 id="yearly-h" className="ap-label">Every year</h3>
            <ul className="ap-rows">
              {home.occasions.map((o) => (
                <li className="ap-row" key={o.id}>
                  <span className="ap-row-t"><strong>{o.person}&apos;s {o.kind}</strong><span className="ap-row-s">{o.day} {MONTH[o.month - 1]} · ${formatUsd(BigInt(o.amount_units))}</span></span>
                  <button type="button" className="ap-mini" onClick={() => { setSheet(null); setAlert({ kind: "remove", id: o.id, label: `${o.person}'s ${o.kind} gift` }); }}>Remove</button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {b && !b.revokedAt && (
          <div className="ap-actions">
            {b.pausedAt
              ? <PillButton chip={false} disabled={busy !== null} onClick={() => setPaused(false)}>Turn Minnly back on</PillButton>
              : <PillButton chip={false} disabled={busy !== null} onClick={() => setPaused(true)}>Pause Minnly</PillButton>}
            <PillButton chip={false} className="pill-soft" disabled={busy !== null} onClick={() => { setSheet(null); setAlert({ kind: "off" }); }}>Turn off completely</PillButton>
          </div>
        )}
      </Sheet>
      {alerts}
      <Loading show={busy === "read"} label="Reading your gift" />
    </AppShell>
  );
}
