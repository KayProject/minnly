"use client";
import { useCallback, useEffect, useState } from "react";
import type { SerializedSession } from "@altananetwork/sdk";
import Link from "next/link";
import { PillButton } from "@/ui/kit/PillButton";
import { SelectMenu } from "@/ui/kit/SelectMenu";
import { AppShell, StepNav } from "@/ui/app/AppShell";
import { Details, Sheet } from "@/ui/app/Sheet";
import { HoldToSpeak } from "@/ui/app/HoldToSpeak";
import { Loading } from "@/ui/app/Loading";
import { recoverBudgetWallet, revokeBudget, signInMessage, signInWithPasskey } from "@/lib/budget/browser";
import { formatUsd } from "@/lib/gifts/split";
import type { Parsed } from "@/lib/gifts/parse";

type Home = {
  giver: { name: string; wallet: string; balanceUnits: string | null };
  budget: { capUnits: string; spentUnits: string; expiresAt: string; revokedAt: string | null; session: SerializedSession } | null;
  people: { id: string; name: string; from_name: string | null }[];
  occasions: { id: string; kind: string; month: number; day: number; amount_units: string; message: string | null; person: string }[];
  gifts: { id: string; person: string; amount_units: string; message: string | null; status: string; due_at: string; failure: string | null; route: string | null; token: string | null }[];
  week: { sent: number; claimed: number; passed: number; returned: number };
};

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const STATUS: Record<string, string> = { scheduled: "Scheduled", sending: "Sending", waiting: "Waiting to be opened", claimed: "Opened", returned: "Came back", failed: "Not sent", passed: "Passed on" };
const ROUTE: Record<string, string> = { currency: "their own currency", gold: "gold", dollars: "dollars", crypto: "crypto" };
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
  nothing_heard: "Nothing was heard. Hold the button and speak a little louder.",
  no_audio: "Nothing was recorded. Hold the button while you speak.",
  too_long: "That was too long. Keep it under a minute.",
  no_voice: "Minnly couldn't hear that just now. Try again, or type it.",
};

export function GiverHome() {
  const [home, setHome] = useState<Home | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [ask, setAsk] = useState("");
  const [draft, setDraft] = useState<(Parsed & { personId: string; newName: string; fromName: string }) | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [view, setView] = useState<"home" | "write" | "check">("home");
  const [sheet, setSheet] = useState<"gifts" | "budget" | "add" | null>(null);
  const [copied, setCopied] = useState(false);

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
        actions={
          <>
            <PillButton disabled={busy === "signin"} onClick={signInHere}>{busy === "signin" ? "Waiting for your phone…" : "Sign in"}</PillButton>
            <Link className="ap-link" href="/start">Start a budget</Link>
          </>
        }
      >
        <div className="ap-head"><h1 className="ap-title">Your gifts</h1><p className="ap-sub">Sign in with the fingerprint or face you used to set up. On a computer, your phone can confirm it.</p></div>
        {msg && <p className="ap-error" role="alert">{msg}</p>}
        <Loading show={busy === "signin"} label="Waiting for your phone" />
      </AppShell>
    );
  if (!home) return <AppShell gift="none"><Loading show label="Getting your gifts" /></AppShell>;

  const b = home.budget;
  const left = b ? BigInt(b.capUnits) - BigInt(b.spentUnits) : 0n;

  function toDraft(p: Parsed) {
    const match = home!.people.find((x) => x.name.toLowerCase() === (p.person ?? "").toLowerCase());
    setDraft({ ...p, personId: match?.id ?? (p.person ? NEW : ""), newName: match ? "" : p.person ?? "", fromName: match?.from_name ?? "" });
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
      const g = await api<{ id: string; due_at: string }>("/api/gifts", { method: "POST", body: JSON.stringify({ personId, amount: draft.amount, dueDate: draft.date, message: draft.message, fromName: draft.fromName }) });
      setDraft(null);
      setAsk("");
      setView("home");
      if (new Date(g.due_at) <= new Date()) await sendNow(g.id);
      await load();
    } catch (e) {
      setMsg(errText[(e as Error).message] ?? "Something went wrong on our side. Nothing was sent. Try again in a minute.");
    } finally {
      setBusy(null);
    }
  }

  async function sendNow(id: string) {
    setBusy(id);
    setMsg(null);
    try {
      const r = await api<{ status: string; link?: string; failure?: string }>(`/api/gifts/${id}/send`, { method: "POST" });
      if (r.link) await share(r.link);
      else if (r.failure) setMsg(errText[r.failure] ?? "Not sent. Try again in a minute.");
      await load();
    } catch (e) {
      setMsg(errText[(e as Error).message] ?? "Something went wrong on our side. Nothing was sent. Try again in a minute.");
    } finally {
      setBusy(null);
    }
  }

  async function share(link: string) {
    if (navigator.share) await navigator.share({ title: "A gift for you", url: link }).catch(() => {});
    else {
      await navigator.clipboard.writeText(link);
      setMsg("Link copied. Send it to them in a private message.");
    }
  }

  async function copyLink(id: string) {
    const { link } = await api<{ link: string }>(`/api/gifts/${id}/link`);
    await share(link);
  }

  async function switchOff() {
    if (!b) return;
    setBusy("revoke");
    try {
      const wallet = await recoverBudgetWallet();
      if (wallet.address.toLowerCase() !== home!.giver.wallet.toLowerCase()) throw new Error("other_wallet");
      const tx = await revokeBudget(wallet, b.session);
      await api("/api/budget/revoked", { method: "POST", body: JSON.stringify({ tx }) });
      setSheet(null);
      await load();
    } catch (e) {
      const m = (e as Error & { name?: string });
      setMsg(m.message === "other_wallet" ? "That passkey opens a different wallet. Use the one you set Minnly up with." : m.name === "NotAllowedError" ? "Cancelled. Minnly is still on." : "Minnly is still on. Try again in a minute.");
    } finally {
      setBusy(null);
    }
  }

  const people = [...home.people.map((p) => ({ value: p.id, label: p.name })), { value: NEW, label: "Someone new", dividerBefore: true }];
  const date = (d: string, opts: Intl.DateTimeFormatOptions) => new Date(d).toLocaleDateString(undefined, opts);
  const balance = home.giver.balanceUnits ? formatUsd(BigInt(home.giver.balanceUnits)) : "0.00";
  const menu = [
    { label: "Add money", onClick: () => setSheet("add") },
    { label: "Your budget", onClick: () => setSheet("budget") },
    { label: "Sign out", onClick: async () => { await fetch("/api/auth/signout", { method: "POST" }); location.href = "/"; } },
  ];
  const choosePerson = (v: string) => setDraft({ ...draft!, personId: v, fromName: home.people.find((p) => p.id === v)?.from_name ?? draft!.fromName });
  async function copyAddress() {
    await navigator.clipboard.writeText(home!.giver.wallet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const giftRow = (g: Home["gifts"][number]) => (
    <li className="ap-row" key={g.id}>
      <span className="ap-row-t">
        <strong>${formatUsd(BigInt(g.amount_units))} to {g.person}</strong>
        <span className="ap-row-s">
          {date(g.due_at, { day: "numeric", month: "short" })} · <span className={`ap-tag is-${g.status}`}>{STATUS[g.status] ?? g.status}{g.route ? ` as ${ROUTE[g.route] ?? g.route}` : ""}</span>
        </span>
      </span>
      {g.status === "scheduled" && <button type="button" className="ap-mini" disabled={busy === g.id} onClick={() => sendNow(g.id)}>{busy === g.id ? "Sending…" : "Send now"}</button>}
      {g.status === "waiting" && <button type="button" className="ap-mini" onClick={() => copyLink(g.id)}>Share link</button>}
    </li>
  );
  const speak = (round: boolean) => (
    <HoldToSpeak round={round} label={round ? "Hold to say a gift" : "Hold to say it instead"} onAudio={heard} onError={setMsg} disabled={busy === "read"} />
  );

  if (view === "write")
    return (
      <AppShell gift="none" step="write" menu={menu}
        nav={<StepNav label="New gift" n={1} total={2} onBack={() => { setMsg(null); setView("home"); }} />}
        actions={<PillButton type="submit" form="ask-form" disabled={!ask.trim() || busy === "read"}>{busy === "read" ? "Reading…" : "Continue"}</PillButton>}>
        <div className="ap-head"><h1 className="ap-title">Who and when?</h1><p className="ap-sub">Say it the way you would to a friend.</p></div>
        <form id="ask-form" onSubmit={(e) => { e.preventDefault(); read(); }} className="ap-group">
          <label className="ap-label" htmlFor="ask">Your gift</label>
          <textarea id="ask" className="ap-input" value={ask} maxLength={500} onChange={(e) => setAsk(e.target.value)} placeholder={'Send Tolu $20 for her birthday on Friday "Happy birthday, sis"'} />
        </form>
        {speak(false)}
        {msg && <p className="ap-note" role="status">{msg}</p>}
        <Loading show={busy !== null} label={busy === "read" ? "Reading your gift" : busy === "confirm" ? "Saving your gift" : busy === "revoke" ? "Switching Minnly off" : "Sending your gift"} />
      </AppShell>
    );

  if (view === "check" && draft)
    return (
      <AppShell gift="none" step="check" menu={menu}
        nav={<StepNav label="New gift" n={2} total={2} disabled={busy === "confirm"} onBack={() => { setMsg(null); setView("write"); }} />}
        actions={<PillButton type="submit" form="check-form" disabled={busy === "confirm" || !draft.personId || !draft.amount || !draft.date || !draft.fromName.trim()}>{busy === "confirm" ? "Saving…" : "Confirm"}</PillButton>}>
        <div className="ap-head"><h1 className="ap-title">Check it before it goes</h1></div>
        <form id="check-form" className="ap-group hm-check" onSubmit={(e) => { e.preventDefault(); confirm(); }} aria-label="Check the gift">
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
          <label className="ap-group"><span className="ap-label">Message</span><textarea className="ap-input hm-msg" maxLength={280} value={draft.message ?? ""} onChange={(e) => setDraft({ ...draft, message: e.target.value })} /></label>
          <label className="ap-check">
            <input type="checkbox" checked={draft.repeat === "yearly"} onChange={(e) => setDraft({ ...draft, repeat: e.target.checked ? "yearly" : "once" })} />
            <span>Send this every year</span>
          </label>
        </form>
        {msg && <p className="ap-note" role="status">{msg}</p>}
        <Loading show={busy !== null} label={busy === "read" ? "Reading your gift" : busy === "confirm" ? "Saving your gift" : busy === "revoke" ? "Switching Minnly off" : "Sending your gift"} />
      </AppShell>
    );

  const latest = home.gifts.slice(0, 3);
  return (
    <AppShell gift="none" step="home" menu={menu}
      actions={!b?.revokedAt && (
        <div className="hm-dock">
          <PillButton onClick={() => { setMsg(null); setView("write"); }}>Send a gift</PillButton>
          {speak(true)}
        </div>
      )}>
      <section className="ap-figure" aria-label="Budget">
        <span>{b?.revokedAt ? "Switched off" : "Left this month"}</span>
        <strong>${formatUsd(left > 0n ? left : 0n)}</strong>
        <span>of ${b ? formatUsd(BigInt(b.capUnits)) : "0"} a month</span>
      </section>

      {msg && <p className="ap-note" role="status">{msg}</p>}

      <section className="ap-group hm-gifts" aria-labelledby="gifts-h">
        <div className="hm-head">
          <h2 id="gifts-h" className="ap-label">Gifts</h2>
          {home.gifts.length > latest.length && <button type="button" className="ap-more" aria-haspopup="dialog" onClick={() => setSheet("gifts")}>See all {home.gifts.length}</button>}
        </div>
        {home.gifts.length === 0 ? <p className="ap-quiet">No gifts yet. Send the first one below.</p> : <ul className="ap-rows">{latest.map(giftRow)}</ul>}
      </section>

      <section aria-labelledby="week-h">
        <h2 id="week-h" className="ap-label">This week</h2>
        <dl className="hm-week">
          <div><dt>Sent</dt><dd>{home.week.sent}</dd></div>
          <div><dt>Opened</dt><dd>{home.week.claimed}</dd></div>
          <div><dt>Passed on</dt><dd>{home.week.passed}</dd></div>
          <div><dt>Came back</dt><dd>{home.week.returned}</dd></div>
        </dl>
      </section>

      <Sheet open={sheet === "gifts"} onClose={() => setSheet(null)} title="Gifts">
        <ul className="ap-rows">{home.gifts.map(giftRow)}</ul>
      </Sheet>

      <Sheet open={sheet === "add"} onClose={() => setSheet(null)} title="Add money">
        <div className="ap-figure"><span>Your balance</span><strong>${balance}</strong></div>
        <p>Send dollars to your Minnly address from MiniPay or Valora.</p>
        <PillButton chip={false} onClick={copyAddress}>{copied ? "Copied" : "Copy your Minnly address"}</PillButton>
        <Details>
          <p className="ap-key">{home.giver.wallet}</p>
          <p>The budget is kept in USDT on the Celo network. Sending from an exchange? Choose USDT and the Celo network when you withdraw. USDT sent on any other network won&apos;t arrive.</p>
        </Details>
      </Sheet>

      <Sheet open={sheet === "budget"} onClose={() => setSheet(null)} title="Your budget">
        <ul className="ap-rows">
          <li className="ap-row"><span className="ap-row-t">Your balance</span><span className="ap-row-v">${balance}</span></li>
          <li className="ap-row"><span className="ap-row-t">Monthly limit</span><span className="ap-row-v">${b ? formatUsd(BigInt(b.capUnits)) : "0"}</span></li>
          <li className="ap-row"><span className="ap-row-t">Runs until</span><span className="ap-row-v">{b ? date(b.expiresAt, { day: "numeric", month: "short", year: "numeric" }) : "Not set up"}</span></li>
        </ul>
        {home.occasions.length > 0 && (
          <section className="ap-group" aria-labelledby="yearly-h">
            <h3 id="yearly-h" className="ap-label">Every year</h3>
            <ul className="ap-rows">
              {home.occasions.map((o) => (
                <li className="ap-row" key={o.id}>
                  <span className="ap-row-t"><strong>{o.person}&apos;s {o.kind}</strong><span className="ap-row-s">{o.day} {MONTH[o.month - 1]} · ${formatUsd(BigInt(o.amount_units))}</span></span>
                  <button type="button" className="ap-mini" onClick={async () => { await api(`/api/occasions/${o.id}`, { method: "DELETE" }); load(); }}>Remove</button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {b && !b.revokedAt && (
          <div className="ap-actions">
            <button type="button" className="ap-link" disabled={busy === "revoke"} onClick={switchOff}>{busy === "revoke" ? "Confirm on your phone…" : "Switch Minnly off"}</button>
            <p className="ap-quiet">Minnly stops sending gifts. Your money stays where it is.</p>
          </div>
        )}
      </Sheet>
      <Loading show={busy !== null} label={busy === "read" ? "Reading your gift" : busy === "confirm" ? "Saving your gift" : busy === "revoke" ? "Switching Minnly off" : "Sending your gift"} />
    </AppShell>
  );
}
