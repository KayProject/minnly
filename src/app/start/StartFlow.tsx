"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { erc20Abi, formatUnits, type Address, type Hex } from "viem";
import { PillButton } from "@/ui/kit/PillButton";
import { AppShell, StepNav } from "@/ui/app/AppShell";
import { Details } from "@/ui/app/Sheet";
import { Loading } from "@/ui/app/Loading";
import { SelectMenu } from "@/ui/kit/SelectMenu";
import { createBudgetWallet, grantBudget, paySetupFee, recoverBudgetWallet, signInMessage, signInWithPasskey } from "@/lib/budget/browser";
import { SETUP_FEE_UNITS } from "@/lib/budget/fee";
import { publicClient } from "@/lib/chain/public";
import { USDT } from "@/lib/chain/constants";
import { parseUsd } from "@/lib/gifts/split";

type Step = "begin" | "fund" | "rules" | "granting";
type Granted = { session: unknown; tx: Hex | null; fee: { feeUnits: string; agent: Address }; feeTx?: Hex | null };
type Wallet = Awaited<ReturnType<typeof createBudgetWallet>>;

const MONTHS = [3, 6, 12].map((m) => ({ value: String(m), label: `${m} months`, hint: m === 12 ? "Covers every birthday" : undefined }));
const STEP_NO: Record<Step, number> = { begin: 1, fund: 2, rules: 3, granting: 3 };
const HEAD: Record<Step, [string, string]> = {
  begin: ["Start a budget", "Set money aside for gifts. Minnly sends each one on its day, and each person chooses what theirs becomes."],
  fund: ["Add money", "Send dollars from MiniPay or Valora. $2 is enough to start: $1 to give and the one-time $1 setup fee."],
  rules: ["Monthly limit", "The most Minnly can give in gifts each month."],
  granting: ["Monthly limit", "The most Minnly can give in gifts each month."],
};

const ERRORS: Record<string, string> = {
  no_setup: "Your setup timed out. Reload the page and start again.",
  grant_not_onchain: "Your phone hasn't confirmed the budget yet. Wait a few seconds and press the button again.",
  wrong_session_key: "Something didn't match. Reload the page and start again.",
  too_many_requests: "Too many tries in a short time. Wait a few minutes.",
  contract_not_deployed: "Minnly isn't taking new budgets yet.",
  fund_first: "Add at least $2 first: $1 to give and the $1 setup fee.",
  not_a_new_wallet: "This Minnly address has been used before. Reload the page and start again.",
  setup_fee_unpaid: "Your budget is set but the $1 setup fee hasn't gone through. Press Pay $1 setup fee to finish.",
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
  const router = useRouter();
  const [ready, setReady] = useState<boolean | null>(null);
  const [step, setStep] = useState<Step>("begin");
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [cap, setCap] = useState("50");
  const [months, setMonths] = useState("12");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [granted, setGranted] = useState<Granted | null>(null);

  useEffect(() => {
    fetch("/api/contract").then((r) => r.json()).then((c) => setReady(Boolean(c.ready))).catch(() => setReady(false));
  }, []);

  useEffect(() => {
    if (step !== "fund" || !wallet) return;
    const read = () =>
      publicClient().readContract({ address: USDT, abi: erc20Abi, functionName: "balanceOf", args: [wallet.address as Address] }).then(setBalance).catch(() => {});
    read();
    const t = setInterval(read, 5000);
    return () => clearInterval(t);
  }, [step, wallet]);

  async function openWallet(existing: boolean) {
    setBusy(true);
    setError(null);
    try {
      setWallet(existing ? await recoverBudgetWallet() : await createBudgetWallet());
      setStep("fund");
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }

  /** Someone who set up before signs in; a passkey whose setup never finished picks up at Add money. */
  async function signInAgain() {
    setBusy(true);
    setError(null);
    try {
      await signInWithPasskey();
      router.push("/app");
    } catch (e) {
      if ((e as Error)?.message === "no_budget") {
        setBusy(false);
        return openWallet(true);
      }
      setError(signInMessage(e));
      setBusy(false);
    }
  }

  async function copy() {
    if (!wallet) return;
    await navigator.clipboard.writeText(wallet.address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const capOk = /^\d+(\.\d{1,2})?$/.test(cap) && Number(cap) >= 1 && Number(cap) <= 10000;

  /** Minnly pays Altana's key registration in CELO; the giver pays it back right after the grant. */
  async function grant() {
    if (!wallet || !capOk) return;
    setBusy(true);
    setError(null);
    setStep("granting");
    try {
      let g = granted;
      if (!g) {
        const k = await fetch("/api/budget/key", { method: "POST" });
        const agent = await k.json();
        if (!k.ok) throw new Error(agent.error);
        const f = await fetch("/api/budget/setup-fee", { method: "POST", body: JSON.stringify({ wallet: wallet.address }) });
        const fee = await f.json();
        if (!f.ok) throw new Error(fee.error);
        const expiry = Math.floor(Date.now() / 1000) + Number(months) * 30 * 86400;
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
      router.push("/app");
    } catch (e) {
      setError(explain(e));
      setStep("rules");
    } finally {
      setBusy(false);
    }
  }

  if (ready === false)
    return (
      <AppShell step="closed">
        <div className="ap-head"><h1 className="ap-title">Start a budget</h1><p className="ap-sub">Minnly isn&apos;t taking new budgets yet. Check back soon.</p></div>
      </AppShell>
    );

  const [title, sub] = HEAD[step];
  const n = STEP_NO[step];
  const dollars = balance === null ? null : Number(formatUnits(balance, 6));
  const funded = balance !== null && balance >= 1_000_000n + SETUP_FEE_UNITS;
  const actions =
    step === "begin" ? (
      <>
        <PillButton disabled={busy || ready === null} onClick={() => openWallet(false)}>{busy ? "Waiting for your phone…" : "Continue"}</PillButton>
        <button type="button" className="ap-link" disabled={busy} onClick={signInAgain}>I&apos;ve set up before</button>
      </>
    ) : step === "fund" ? (
      <>
        <PillButton disabled={!funded} onClick={() => setStep("rules")}>{funded ? "Continue" : "Waiting for your first $2"}</PillButton>
        <button type="button" className="ap-link" onClick={copy}>{copied ? "Copied" : "Copy your Minnly address"}</button>
      </>
    ) : (
      <PillButton type="submit" form="limit" disabled={busy || !capOk}>{step === "granting" ? "Confirm on your phone…" : granted && granted.feeTx === undefined && granted.fee.feeUnits !== "0" ? "Pay $1 setup fee" : "Set my budget"}</PillButton>
    );
  return (
    <AppShell
      step={step === "granting" ? "rules" : step}
      gift={step === "begin" ? "closed" : "none"}
      menu={[{ label: "Your gifts", href: "/app" }]}
      nav={<StepNav label="Setup" n={n} total={3} disabled={busy} onBack={step === "rules" && !granted ? () => setStep("fund") : undefined} />}
      actions={actions}
    >
      <div className="ap-head">
        <h1 className="ap-title">{title}</h1>
        <p className="ap-sub">{sub}</p>
      </div>


      {step === "fund" && wallet && (
        <>
          <div className="ap-figure">
            <span>Your balance</span>
            <strong aria-live="polite">{dollars === null ? "…" : `$${dollars.toFixed(2)}`}</strong>
          </div>
          <Details>
            <p>Your Minnly address:</p>
            <p className="ap-key">{wallet.address}</p>
            <p>The budget is kept in USDT on the Celo network. Sending from an exchange? Choose USDT and the Celo network when you withdraw. USDT sent on any other network won&apos;t arrive.</p>
          </Details>
        </>
      )}

      {(step === "rules" || step === "granting") && (
        <form id="limit" className="st-body" onSubmit={(e) => { e.preventDefault(); grant(); }}>
          <div className="ap-amount">
            <div className="ap-amount-row">
              <span className="ap-amount-cur" aria-hidden="true">$</span>
              <input id="cap" aria-label="Monthly limit in dollars" inputMode="decimal" required value={cap} onChange={(e) => setCap(e.target.value.replace(/[^0-9.]/g, ""))} aria-invalid={!capOk} aria-describedby="cap-help" />
              <span className="ap-unit">a month</span>
            </div>
            <p id="cap-help" className={`ap-hint is-two${capOk ? "" : " is-bad"}`}>{capOk ? "Anything from $1 to $10,000. Gifts wait for next month once it's reached." : "Enter an amount from 1 to 10,000, with at most two decimals."}</p>
          </div>
          <div className="ap-group">
            <span className="ap-label">Keep it going for</span>
            <SelectMenu label="Keep it going for" value={months} options={MONTHS} onChange={setMonths} />
          </div>
          <p className="ap-note">A one-time $1 setup fee comes out of your balance when you set your budget. Your phone asks you to confirm it.</p>
          <Details>
            <p>The setup fee pays Altana, the network that keeps the key below on record. It is charged once, when the budget is first set up.</p>
            <p>Your phone gives Minnly a key that only works with the Minnly gift contract, only up to this limit and only until this date. The Celo network checks every gift against it. You can switch it off at any time.</p>
          </Details>
        </form>
      )}

      {error && <p className="ap-error" role="alert">{error}</p>}
      <Loading show={busy} label={step === "granting" ? "Setting your budget" : "Waiting for your phone"} />
    </AppShell>
  );
}
