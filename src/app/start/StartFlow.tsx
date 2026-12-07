"use client";
import { MINIPAY_SUB, MiniPayActions, useInMiniPay } from "@/ui/app/MiniPayHandoff";
/* eslint-disable @next/next/no-img-element -- small local marks and gift art at fixed sizes */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { turnOnPush } from "@/lib/pushClient";
import { useRouter } from "next/navigation";
import { erc20Abi, formatUnits, type Address, type Hex } from "viem";
import { PillButton } from "@/ui/kit/PillButton";
import { HoldButton } from "@/ui/kit/HoldButton";
import { AppShell, HeroHead, StepNav } from "@/ui/app/AppShell";
import { Details } from "@/ui/app/Sheet";
import { createBudgetWallet, grantBudget, paySetupFee, recoverBudgetWallet, signInMessage, signInWithPasskey } from "@/lib/budget/browser";
import { SETUP_FEE_UNITS, feeUnitsFor } from "@/lib/budget/fee";
import { publicClient } from "@/lib/chain/public";
import { USDT } from "@/lib/chain/constants";
import { parseUsd } from "@/lib/gifts/split";
import { previewAt } from "@/lib/preview";
import { Mark } from "@/ui/parts/Mark";
import { AddMoney } from "@/ui/app/AddMoney";
import "./setup.css";

type Step = "tour" | "passkey" | "fund" | "rules" | "confirm" | "notify" | "done";
type Granted = { session: unknown; tx: Hex | null; fee: { feeUnits: string; agent: Address }; feeTx?: Hex | null };
type Wallet = Awaited<ReturnType<typeof createBudgetWallet>>;
/** A wallet this person already has: signed in with a budget before ("again"), or a setup left unfinished on this device ("resume"). */
type Known = { wallet: string; mode: "again" | "resume" };
const PENDING = "minnly.setup";

/** Minnly's key lasts 50 years, so a budget never needs renewing; pausing and switching off are the giver's controls. */
const KEY_YEARS = 50;
// The bars at the top count the five setup screens; the tour and the finish stand outside them.
const STEP_NO: Partial<Record<Step, number>> = { passkey: 1, fund: 2, rules: 3, confirm: 4, notify: 5 };
/** The title and line on each screen; `fee` and `need` are dollar texts such as "$1" and "$2". */
const head = (step: Exclude<Step, "tour">, fee: string, need: string, known: Known | null): [string, string] => (({
  passkey: known?.mode === "again"
    ? ["Set Minnly up again", "Use the passkey you made before. Your Minnly address stays the same."]
    : known?.mode === "resume"
      ? ["Finish your setup", "Use the passkey you made earlier. Your Minnly address stays the same."]
      : ["Make your passkey", "Your face or fingerprint opens your budget. There's no password to remember."],
  fund: ["Add money", "Money you add stays in your wallet until Minnly sends a gift."],
  rules: ["Monthly limit", "The most Minnly can give in gifts each month."],
  confirm: ["Check and confirm", "Your phone asks you to confirm twice."],
  notify: ["Turn on notifications", "Know when a gift goes out and when it's opened."],
  done: ["Your budget is ready", "Tell Minnly who to send gifts to and when. It takes care of the rest."],
}) as Record<Exclude<Step, "tour">, [string, string]>)[step];

const TOUR = [
  { title: "Set money aside once", sub: "Add dollars and choose a monthly limit. Minnly handles the rest." },
  { title: "Tell it who and when", sub: "Type it or say it. Minnly remembers the date, every year." },
  { title: "They choose what it becomes", sub: "On the day, they get a link and pick naira, gold, dollars or crypto. Or they pass it on." },
  { title: "You stay in charge", sub: "Pause Minnly any time. A gift nobody opens comes back to you." },
];


const ERRORS: Record<string, string> = {
  no_setup: "Your setup timed out. Reload the page and start again.",
  grant_not_onchain: "Your phone hasn't confirmed the budget yet. Wait a few seconds and press the button again.",
  grant_failed: "The budget didn't go through on Celo. Nothing was taken. Hold the button again.",
  wrong_session_key: "Something didn't match. Reload the page and start again.",
  too_many_requests: "Too many tries in a short time. Wait a few minutes.",
  contract_not_deployed: "Minnly isn't taking new budgets yet.",
  fund_first: "Add enough for your first gift and the setup fee first.",
  not_a_new_wallet: "This Minnly address has been used before. Reload the page and start again.",
  setup_fee_unpaid: "Your budget is set but the setup fee hasn't gone through. Hold the button again to finish.",
  wrong_passkey: "That passkey opens a different Minnly address. Pick the passkey you set up with before.",
  passkey_unreadable: "We couldn't read that passkey. Try again, and pick the same passkey both times if your phone asks twice.",
  not_a_minnly_passkey: "That passkey isn't from Minnly. Pick the one named Minnly gifting budget.",
  fee_front_failed: "We couldn't start your setup just now. Nothing was taken. Try again in a minute.",
  no_celo_price: "We couldn't start your setup just now. Nothing was taken. Try again in a minute.",
};

/** Passkey and network errors in words a person can act on. */
function explain(e: unknown) {
  const err = e as Error & { name?: string };
  if (err?.name === "NotAllowedError" || /not allowed|cancel/i.test(err?.message ?? "")) return "Cancelled. Press the button again when you're ready.";
  return ERRORS[err?.message] ?? "Something went wrong on our side. Nothing was taken. Try again in a minute.";
}


export function StartFlow() {
  const inMiniPay = useInMiniPay();
  const router = useRouter();
  const [ready, setReady] = useState<boolean | null>(null);
  const [step, setStep] = useState<Step>("tour");
  const [card, setCard] = useState(0);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [cap, setCap] = useState("50");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"passkey" | "signin" | "grant" | "notify" | null>(null);
  const [adding, setAdding] = useState(false);
  const [granted, setGranted] = useState<Granted | null>(null);
  const swipe = useRef<number | null>(null);
  const [known, setKnown] = useState<Known | null>(null);

  // Preview only: jump straight to a later screen.
  useEffect(() => {
    const at = previewAt() as Step | null;
    if (!at || at === "tour") return;
    if (at === "passkey") return void queueMicrotask(() => setStep("passkey"));
    createBudgetWallet().then((w) => { setWallet(w); setStep(at); });
  }, []);

  // Someone who already has a Minnly wallet sets up on that same wallet, never a new one.
  useEffect(() => {
    if (previewAt()) return;
    fetch("/api/me").then(async (r) => {
      if (r.ok) {
        const me = await r.json();
        if (me.budget && !me.budget.revokedAt && new Date(me.budget.expiresAt) > new Date()) return router.replace("/app");
        setKnown({ wallet: me.giver.wallet, mode: "again" });
        setStep("passkey");
        return;
      }
      const pending = localStorage.getItem(PENDING);
      if (pending) { setKnown({ wallet: pending, mode: "resume" }); setStep("passkey"); }
    }).catch(() => {});
  }, [router]);

  useEffect(() => {
    fetch("/api/contract").then((r) => r.json()).then((c) => setReady(Boolean(c.ready))).catch(() => setReady(false));
  }, []);

  useEffect(() => {
    if ((step !== "fund" && step !== "confirm") || !wallet) return;
    const read = () =>
      publicClient().readContract({ address: USDT, abi: erc20Abi, functionName: "balanceOf", args: [wallet.address as Address] }).then(setBalance).catch(() => {});
    read();
    const t = setInterval(read, 5000);
    return () => clearInterval(t);
  }, [step, wallet]);

  function go(next: Step) {
    setError(null);
    setStep(next);
  }

  async function openWallet(existing: boolean) {
    setBusy("passkey");
    setError(null);
    try {
      const w = existing ? await recoverBudgetWallet() : await createBudgetWallet();
      if (known && w.address.toLowerCase() !== known.wallet.toLowerCase()) throw new Error("wrong_passkey");
      if (!existing) localStorage.setItem(PENDING, w.address);
      setWallet(w);
      setStep("fund");
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(null);
    }
  }

  /** Someone who set up before signs in; a passkey whose setup never finished picks up at Add money. */
  async function signInAgain() {
    setBusy("signin");
    setError(null);
    try {
      await signInWithPasskey();
      router.push("/app");
    } catch (e) {
      if ((e as Error)?.message === "no_budget") {
        setBusy(null);
        return openWallet(true);
      }
      setError(signInMessage(e));
      setBusy(null);
    }
  }

  const capOk = /^\d+(\.\d{1,2})?$/.test(cap) && Number(cap) >= 1 && Number(cap) <= 10000;

  /** Minnly pays Altana's key registration in CELO; the giver pays it back right after the grant. */
  async function grant() {
    if (!wallet || !capOk) return;
    setBusy("grant");
    setError(null);
    try {
      let g = granted;
      if (!g) {
        const k = await fetch("/api/budget/key", { method: "POST" });
        const agent = await k.json();
        if (!k.ok) throw new Error(agent.error);
        const f = await fetch("/api/budget/setup-fee", { method: "POST", body: JSON.stringify({ wallet: wallet.address }) });
        const fee = await f.json();
        if (!f.ok) throw new Error(fee.error);
        const expiry = Math.floor(Date.now() / 1000) + KEY_YEARS * 365 * 86400;
        const r = await grantBudget(wallet, agent, parseUsd(cap), expiry);
        g = { session: r.session, tx: r.tx, fee };
        setGranted(g);
      }
      if (g.feeTx === undefined) {
        const feeTx = g.fee.feeUnits === "0" ? null : await paySetupFee(wallet, g.fee.agent, BigInt(g.fee.feeUnits)).catch((e) => {
          throw (e as Error)?.name === "NotAllowedError" ? e : new Error("setup_fee_unpaid");
        });
        g = { ...g, feeTx };
        setGranted(g);
      }
      const r = await fetch("/api/budget", { method: "POST", body: JSON.stringify({ session: g.session, grantTx: g.tx, feeTx: g.feeTx }) });
      if (!r.ok) throw new Error((await r.json()).error);
      localStorage.removeItem(PENDING);
      setStep("notify");
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(null);
    }
  }

  /** Asks the browser for permission and subscribes it; either answer moves on. */
  async function notify() {
    setBusy("notify");
    try {
      await turnOnPush();
    } catch {}
    setBusy(null);
    setStep("done");
  }

  if (ready === false)
    return (
      <AppShell step="closed" gift="closed" hero={<HeroHead title="Start a budget" sub="Minnly isn't taking new budgets yet. Check back soon." />} />
    );

  const dollars = balance === null ? null : Number(formatUnits(balance, 6));
  // Setting up again registers only Minnly's new key; a new wallet registers the passkey too.
  const feeUnits = known?.mode === "again" ? feeUnitsFor(1) : SETUP_FEE_UNITS;
  const usd = (u: bigint) => { const n = Number(formatUnits(u, 6)); return `$${Number.isInteger(n) ? n : n.toFixed(2)}`; };
  const need = Number(formatUnits(1_000_000n + feeUnits, 6));
  const funded = balance !== null && balance >= 1_000_000n + feeUnits;
  const feeDue = granted && granted.feeTx === undefined && granted.fee.feeUnits !== "0";
  const charge = (on: boolean) => (on ? "is-charging" : undefined);
  const last = card === TOUR.length - 1;

  const actions =
    step === "tour" ? (
      <>
        <PillButton disabled={ready === null && last} onClick={() => (last ? go("passkey") : setCard(card + 1))}>{last ? "Start my budget" : "Next"}</PillButton>
        <PillButton chip={false} className="pill-soft" onClick={() => go("passkey")}>{last ? "Back to the start" : "Skip"}</PillButton>
      </>
    ) : step === "passkey" && inMiniPay ? (
      <MiniPayActions path="/start" />
    ) : step === "passkey" ? (
      <>
        {known ? (
          <PillButton className={charge(busy === "passkey")} disabled={busy !== null || ready === null} onClick={() => openWallet(true)}>{busy === "passkey" ? "Waiting for your phone" : "Use my passkey"}</PillButton>
        ) : (
          <PillButton className={charge(busy === "passkey")} disabled={busy !== null || ready === null} onClick={() => openWallet(false)}>{busy === "passkey" ? "Waiting for your phone" : "Create my passkey"}</PillButton>
        )}
        {known?.mode === "resume" ? (
          <PillButton chip={false} className="pill-soft" disabled={busy !== null} onClick={() => { localStorage.removeItem(PENDING); setKnown(null); }}>Start over with a new passkey</PillButton>
        ) : !known && (
          <PillButton chip={false} className={["pill-soft", charge(busy === "signin")].filter(Boolean).join(" ")} disabled={busy !== null} onClick={signInAgain}>{busy === "signin" ? "Waiting for your phone" : "I've set up before"}</PillButton>
        )}
      </>
    ) : step === "fund" ? (
      funded ? <PillButton onClick={() => go("rules")}>Continue</PillButton> : undefined
    ) : step === "rules" ? (
      <PillButton type="submit" form="limit" disabled={!capOk}>Continue</PillButton>
    ) : step === "confirm" ? (
      <HoldButton busy={busy === "grant"} busyLabel="Confirm on your phone" disabled={busy !== null && busy !== "grant"} onConfirm={grant}>{feeDue ? `Hold to pay ${usd(BigInt(granted.fee.feeUnits))} and start` : "Hold to set my budget"}</HoldButton>
    ) : step === "notify" ? (
      <>
        <PillButton className={charge(busy === "notify")} disabled={busy !== null} onClick={notify}>{busy === "notify" ? "Waiting for your answer" : "Turn on"}</PillButton>
        <PillButton chip={false} className="pill-soft" disabled={busy !== null} onClick={() => go("done")}>Not now</PillButton>
      </>
    ) : (
      <PillButton onClick={() => router.push("/app?new")}>Send your first gift</PillButton>
    );

  const back =
    step === "passkey" && !known ? () => { setCard(TOUR.length - 1); go("tour"); }
    : step === "rules" ? () => go("fund")
    : step === "confirm" && !granted ? () => go("rules")
    : undefined;
  const n = STEP_NO[step];
  const nav = n ? <StepNav label="Setup" n={n} total={5} disabled={busy !== null} onBack={back} /> : undefined;
  const [title, sub] = step === "tour" ? [TOUR[card].title, TOUR[card].sub] : step === "passkey" && inMiniPay ? ["Open Minnly in Chrome", MINIPAY_SUB] : head(step, usd(feeUnits), usd(1_000_000n + feeUnits), known);

  if (step === "fund" && adding && wallet) {
    const short = Math.max(0, need - (dollars ?? 0));
    return (
      <AddMoney address={wallet.address} min={Math.ceil(short * 100) / 100} hint={`Your balance is $${(dollars ?? 0).toFixed(2)}`}
        menu={[{ label: "Your gifts", href: "/app" }]} onClose={() => setAdding(false)} onAdded={() => setAdding(false)} />
    );
  }

  return (
    <AppShell step={step === "tour" ? `tour-${card}` : step} gift="none" menu={[{ label: "Your gifts", href: "/app" }]} nav={nav} actions={actions} hero={<HeroHead title={title} sub={sub} />}>
      <div
        className="su"
        onPointerDown={(e) => { if (step === "tour") swipe.current = e.clientX; }}
        onPointerUp={(e) => {
          if (step !== "tour" || swipe.current === null) return;
          const dx = e.clientX - swipe.current;
          swipe.current = null;
          if (dx < -48 && !last) setCard(card + 1);
          if (dx > 48 && card > 0) setCard(card - 1);
        }}
      >
        <div className="su-stage">
          {step === "tour" && <TourScene n={card} />}

          {step === "passkey" && (
            <div className={`su-key${busy ? " is-busy" : ""}`}>
              <span className="su-key-ring"><Mark /></span>
              <span className="su-chip"><span className="su-dot is-ok" />Face or fingerprint</span>
            </div>
          )}

          {step === "fund" && (
            <div className="su-balance">
              <span className="su-balance-label">Your balance</span>
              <span className="su-amount" aria-live="polite">
                {dollars === null ? <b>…</b> : <><b>${Math.floor(dollars)}</b><small>.{dollars.toFixed(2).split(".")[1]}</small></>}
              </span>
              <span className={`su-meter${funded ? " is-full" : ""}`} aria-hidden="true"><i style={{ "--fill": Math.min(1, (dollars ?? 0) / need) } as CSSProperties} /></span>
              {funded && <span className="su-chip"><span className="su-dot is-ok" />Ready to set your budget</span>}
              <button type="button" className="su-plus" disabled={!wallet} onClick={() => setAdding(true)}>
                <i aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M11 11V5H13V11H19V13H13V19H11V13H5V11H11Z" /></svg></i>
                {funded ? "Add more" : "Add money"}
              </button>
            </div>
          )}

          {step === "rules" && (
            <div className="su-big"><b>${capOk ? Number(cap).toLocaleString("en-US") : "…"}</b><span>a month, at most</span></div>
          )}

          {step === "confirm" && (
            <div className="su-big"><b>${Number(cap).toLocaleString("en-US")}</b><span>a month, at most</span></div>
          )}

          {step === "notify" && (
            <div className="su-stack">
              <div className="su-note"><span className="su-note-icon"><Mark /></span><div><b>Minnly</b><span>Tolu opened your gift and chose gold.</span><small>now</small></div></div>
              <div className="su-note"><span className="su-note-icon"><Mark /></span><div><b>Minnly</b><span>Chidi&apos;s gift goes out tomorrow.</span><small>9:00</small></div></div>
            </div>
          )}

          {step === "done" && (
            <div className="su-stack">
              <img className="su-gift" src="/gift/open-sm.webp" alt="" width={160} height={160} />
              <span className="su-chip"><span className="su-dot is-ok" />${Number(cap).toLocaleString("en-US")} a month</span>
            </div>
          )}
        </div>

        {step === "tour" && (
          <div className="su-dots">
            {TOUR.map((t, i) => (
              <button key={i} type="button" aria-label={`Card ${i + 1} of ${TOUR.length}: ${t.title}`} aria-current={i === card ? "step" : undefined} onClick={() => setCard(i)}>
                <span className={i === card ? "is-on" : ""} />
              </button>
            ))}
          </div>
        )}

        {step === "rules" && (
          <form id="limit" className="st-body" onSubmit={(e) => { e.preventDefault(); if (capOk) go("confirm"); }}>
            <div className="ap-amount">
              <div className="ap-amount-row">
                <span className="ap-amount-cur" aria-hidden="true">$</span>
                <input id="cap" aria-label="Monthly limit in dollars" inputMode="decimal" required value={cap} onChange={(e) => setCap(e.target.value.replace(/[^0-9.]/g, ""))} aria-invalid={!capOk} aria-describedby="cap-help" />
                <span className="ap-unit">a month</span>
              </div>
              <p id="cap-help" className={`ap-hint is-two${capOk ? "" : " is-bad"}`}>{capOk ? "Anything from $1 to $10,000. Network fees count towards it, a few cents a gift. A gift that would go over it isn't sent." : "Enter an amount from 1 to 10,000, with at most two decimals."}</p>
            </div>
          </form>
        )}

        {step === "confirm" && (
          <>
            <ul className="su-receipt">
              <li>Monthly limit<b>${Number(cap).toLocaleString("en-US")}</b></li>
              <li>Runs until<b>You switch it off</b></li>
              <li>{known?.mode === "again" ? "Setup fee for the new key" : "Setup fee"}<b>{usd(feeUnits)}</b></li>
              <li>In your budget<b>{dollars === null ? "…" : `$${dollars.toFixed(2)}`}</b></li>
            </ul>
            <Details>
              <p>{known?.mode === "again"
                ? `The setup fee pays Altana, the network that keeps your budget key on record. Setting up again registers one new key for Minnly, so it's ${usd(feeUnits)}.`
                : "The setup fee pays Altana, the network that keeps your budget keys on record. You pay it when the budget is first set up."}</p>
              <p>Your phone gives Minnly a key that only works with the Minnly gift contract and only up to this limit. The Celo network checks every gift against it. You can pause Minnly or switch it off at any time.</p>
            </Details>
          </>
        )}

        {error && <p className="ap-error" role="alert">{error}</p>}
      </div>
    </AppShell>
  );
}

/** The picture on each tour card, built from the app's own parts. */
function TourScene({ n }: { n: number }) {
  if (n === 0)
    return (
      <div className="su-stack">
        <img className="su-gift" src="/gift/closed-sm.webp" alt="" width={160} height={160} />
        <span className="su-chip"><span className="su-dot is-ok" />$50 a month</span>
      </div>
    );
  if (n === 1)
    return (
      <div className="su-stack">
        <p className="su-bubble">Send Tolu $20 on her birthday</p>
        <span className="su-chip">14 March, every year</span>
      </div>
    );
  if (n === 2)
    return (
      <div className="su-stack">
        <img className="su-gift" src="/gift/open-sm.webp" alt="" width={160} height={160} />
        <span className="su-marks" aria-hidden="true">
          <img src="/marks/flag-ng.svg" alt="" width={40} height={40} />
          <img src="/marks/gold.webp" alt="" width={40} height={40} />
          <img src="/marks/flag-us.svg" alt="" width={40} height={40} />
          <img src="/marks/usdt.svg" alt="" width={40} height={40} />
        </span>
      </div>
    );
  return (
    <div className="su-stack">
      <div className="su-switch"><b>Minnly is on</b><i aria-hidden="true" /></div>
      <span className="su-chip">Unopened gifts come back to you</span>
    </div>
  );
}
