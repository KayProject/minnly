"use client";
import { useCallback, useEffect, useState } from "react";
import type { SerializedSession } from "@altananetwork/sdk";
import { PillButton, PillLink } from "@/ui/kit/PillButton";
import { SelectMenu } from "@/ui/kit/SelectMenu";
import { recoverBudgetWallet, revokeBudget } from "@/lib/budget/browser";
import { formatUsd } from "@/lib/gifts/split";
import type { Parsed } from "@/lib/gifts/parse";

type Home = {
  giver: { name: string; wallet: string; balanceUnits: string | null };
  budget: { capUnits: string; spentUnits: string; expiresAt: string; revokedAt: string | null; session: SerializedSession } | null;
  people: { id: string; name: string }[];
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
};

export function GiverHome() {
  const [home, setHome] = useState<Home | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [ask, setAsk] = useState("");
  const [draft, setDraft] = useState<(Parsed & { personId: string; newName: string }) | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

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

  if (signedOut)
    return (
      <div className="stack">
        <h1 className="display" style={{ fontSize: "var(--t-title1)" }}>Your gifts</h1>
        <p className="muted">Sign in on the device you set your budget up on, or start a budget.</p>
        <PillLink href="/start">Start a budget</PillLink>
      </div>
    );
  if (!home) return <p className="muted" aria-live="polite">Loading your gifts…</p>;

  const b = home.budget;
  const left = b ? BigInt(b.capUnits) - BigInt(b.spentUnits) : 0n;

  async function read() {
    setMsg(null);
    setBusy("read");
    try {
      const p = await api<Parsed>("/api/parse", { method: "POST", body: JSON.stringify({ text: ask }) });
      const match = home!.people.find((x) => x.name.toLowerCase() === (p.person ?? "").toLowerCase());
      setDraft({ ...p, personId: match?.id ?? (p.person ? NEW : ""), newName: match ? "" : p.person ?? "" });
    } catch (e) {
      setMsg((e as Error).message);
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
      if (personId === NEW) personId = (await api<{ id: string }>("/api/people", { method: "POST", body: JSON.stringify({ name: draft.newName }) })).id;
      if (draft.repeat === "yearly") {
        await api("/api/occasions", { method: "POST", body: JSON.stringify({ personId, kind: draft.occasion ?? "occasion", date: draft.date, amount: draft.amount, message: draft.message }) });
      }
      const g = await api<{ id: string; due_at: string }>("/api/gifts", { method: "POST", body: JSON.stringify({ personId, amount: draft.amount, dueDate: draft.date, message: draft.message }) });
      setDraft(null);
      setAsk("");
      if (new Date(g.due_at) <= new Date()) await sendNow(g.id);
      await load();
    } catch (e) {
      setMsg(errText[(e as Error).message] ?? (e as Error).message);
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
      else if (r.failure) setMsg(errText[r.failure] ?? `Not sent: ${r.failure}`);
      await load();
    } catch (e) {
      setMsg(errText[(e as Error).message] ?? (e as Error).message);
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
      if (wallet.address.toLowerCase() !== home!.giver.wallet.toLowerCase()) throw new Error("that passkey opens a different wallet");
      const tx = await revokeBudget(wallet, b.session);
      await api("/api/budget/revoked", { method: "POST", body: JSON.stringify({ tx }) });
      await load();
    } catch (e) {
      setMsg(`Not switched off: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  const people = [...home.people.map((p) => ({ value: p.id, label: p.name })), { value: NEW, label: "Someone new", dividerBefore: true }];

  return (
    <div className="stack-lg">
      <section className="panel night" style={{ paddingBottom: 64 }}>
        <p className="meta" style={{ margin: 0 }}>{home.giver.name.toUpperCase()}&apos;S BUDGET{b?.revokedAt ? " · SWITCHED OFF" : ""}</p>
        <p className="display" style={{ fontSize: "clamp(2.5rem, 12vw, 4rem)", margin: "12px 0 4px" }}>${formatUsd(left > 0n ? left : 0n)}</p>
        <p style={{ margin: 0 }}>left this month of ${b ? formatUsd(BigInt(b.capUnits)) : "0"}</p>
        <p className="meta">In the wallet: ${home.giver.balanceUnits ? formatUsd(BigInt(home.giver.balanceUnits)) : "—"} · Runs until {b ? new Date(b.expiresAt).toLocaleDateString() : "—"}</p>
        <div className="ramp grey" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      </section>

      {!b?.revokedAt && (
        <section className="card stack">
          <h2 className="title3">Who and when?</h2>
          <form onSubmit={(e) => { e.preventDefault(); read(); }} className="stack">
            <label className="field">
              <span className="sr">Tell Minnly about a gift</span>
              <textarea className="input" value={ask} maxLength={500} onChange={(e) => setAsk(e.target.value)} placeholder={'Send Tolu $20 for her birthday on Friday "Happy birthday, sis"'} />
            </label>
            <PillButton type="submit" disabled={!ask.trim() || busy === "read"}>{busy === "read" ? "Reading…" : "Continue"}</PillButton>
          </form>
        </section>
      )}

      {draft && (
        <form className="card stack" onSubmit={(e) => { e.preventDefault(); confirm(); }} aria-label="Check the gift">
          <h2 className="title3">Check it before it goes</h2>
          <div className="field">
            <span style={{ display: "block", fontSize: "var(--t-cap2)", fontWeight: 600, marginBottom: 8 }}>To</span>
            <SelectMenu label="Person" value={draft.personId} options={people} onChange={(v) => setDraft({ ...draft, personId: v })} placeholder="Choose someone" />
          </div>
          {draft.personId === NEW && (
            <label className="field"><span>Their name</span><input className="input" required value={draft.newName} onChange={(e) => setDraft({ ...draft, newName: e.target.value })} /></label>
          )}
          <label className="field"><span>Amount (USD)</span><input className="input" inputMode="decimal" required value={draft.amount ?? ""} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} /></label>
          <label className="field"><span>Day</span><input className="input" type="date" required value={draft.date ?? ""} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></label>
          <label className="field"><span>Message</span><textarea className="input" maxLength={280} value={draft.message ?? ""} onChange={(e) => setDraft({ ...draft, message: e.target.value })} /></label>
          <label className="row" style={{ minHeight: 44 }}>
            <input type="checkbox" checked={draft.repeat === "yearly"} onChange={(e) => setDraft({ ...draft, repeat: e.target.checked ? "yearly" : "once" })} style={{ width: 24, height: 24 }} />
            <span>Send this every year</span>
          </label>
          <div className="row">
            <PillButton type="submit" disabled={busy === "confirm" || !draft.personId || !draft.amount || !draft.date}>{busy === "confirm" ? "Saving…" : "Confirm"}</PillButton>
            <PillButton type="button" variant="ghost" chip={false} onClick={() => setDraft(null)}>Cancel</PillButton>
          </div>
        </form>
      )}

      {msg && <p className="note" role="status">{msg}</p>}

      <section className="stack">
        <h2 className="title2">Gifts</h2>
        <p className="foot" style={{ margin: 0 }}>A gift link works like cash: whoever has it can claim the gift. Send each link only to its person, in a private message.</p>
        {home.gifts.length === 0 ? (
          <p className="muted">No gifts yet. Tell Minnly about the first one above.</p>
        ) : (
          <ul className="list" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {home.gifts.map((g) => (
              <li className="item" key={g.id}>
                <span>
                  <strong>${formatUsd(BigInt(g.amount_units))} to {g.person}</strong>
                  <span className="sub">
                    {new Date(g.due_at).toLocaleDateString()} · <span className={`status ${g.status}`}>{STATUS[g.status] ?? g.status}</span>
                    {g.route ? ` as ${ROUTE[g.route] ?? g.route}` : ""}
                  </span>
                </span>
                {g.status === "scheduled" && <PillButton chip={false} variant="ghost" disabled={busy === g.id} onClick={() => sendNow(g.id)}>{busy === g.id ? "Sending…" : "Send now"}</PillButton>}
                {g.status === "waiting" && <PillButton chip={false} variant="ghost" onClick={() => copyLink(g.id)}>Share link</PillButton>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {home.occasions.length > 0 && (
        <section className="stack">
          <h2 className="title2">Every year</h2>
          <ul className="list" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {home.occasions.map((o) => (
              <li className="item" key={o.id}>
                <span><strong>{o.person}&apos;s {o.kind}</strong><span className="sub">{o.day} {MONTH[o.month - 1]} · ${formatUsd(BigInt(o.amount_units))}</span></span>
                <PillButton chip={false} variant="ghost" onClick={async () => { await api(`/api/occasions/${o.id}`, { method: "DELETE" }); load(); }}>Remove</PillButton>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card stack" aria-label="This week">
        <h2 className="title3">This week</h2>
        <p className="muted" style={{ margin: 0 }}>
          {home.week.sent} sent · {home.week.claimed} opened · {home.week.passed} passed on · {home.week.returned} came back
        </p>
      </section>

      {b && !b.revokedAt && (
        <section className="stack">
          <p className="foot">Switching off removes the agent&apos;s key from your wallet. Your USDT stays where it is.</p>
          <PillButton variant="ghost" chip={false} disabled={busy === "revoke"} onClick={switchOff}>{busy === "revoke" ? "Confirm on your device…" : "Switch the agent off"}</PillButton>
        </section>
      )}
    </div>
  );
}
