"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { erc20Abi, formatUnits, type Address } from "viem";
import { PillButton } from "@/ui/kit/PillButton";
import { SelectMenu } from "@/ui/kit/SelectMenu";
import { createBudgetWallet, grantBudget, recoverBudgetWallet } from "@/lib/budget/browser";
import { publicClient } from "@/lib/chain/public";
import { USDT } from "@/lib/chain/constants";
import { parseUsd } from "@/lib/gifts/split";

type Step = "age" | "blocked" | "name" | "fund" | "rules" | "granting";
type Wallet = Awaited<ReturnType<typeof createBudgetWallet>>;

const MONTHS = [3, 6, 12].map((m) => ({ value: String(m), label: `${m} months`, hint: m === 12 ? "Covers every birthday" : undefined }));
const STEP_NO: Partial<Record<Step, number>> = { age: 1, name: 2, fund: 3, rules: 4, granting: 4 };

const ERRORS: Record<string, string> = {
  age_check: "Your setup timed out. Reload the page and start again.",
  no_setup: "Your setup timed out. Reload the page and start again.",
  grant_not_onchain: "Your wallet hasn't confirmed the budget yet. Wait a few seconds and press the button again.",
  wrong_session_key: "Something didn't match. Reload the page and start again.",
  too_many_requests: "Too many tries in a short time. Wait a few minutes.",
  contract_not_deployed: "Minnly isn't taking new budgets yet.",
};

/** Passkey and network errors in words a person can act on. */
function explain(e: unknown) {
  const err = e as Error & { name?: string };
  if (err?.name === "NotAllowedError" || /not allowed|cancel/i.test(err?.message ?? "")) return "Cancelled. Press the button again when you're ready.";
  return ERRORS[err?.message] ?? "Something went wrong on our side. Nothing was taken from your wallet. Try again in a minute.";
}

export function StartFlow() {
  const router = useRouter();
  const [ready, setReady] = useState<boolean | null>(null);
  const [step, setStep] = useState<Step>("age");
  const [dob, setDob] = useState("");
  const [name, setName] = useState("");
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [cap, setCap] = useState("50");
  const [months, setMonths] = useState("12");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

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

  async function checkAge() {
    setError(null);
    setBusy(true);
    try {
      const r = await fetch("/api/age", { method: "POST", body: JSON.stringify({ dob }) }).then((x) => x.json());
      if (r.error) throw new Error(r.error);
      setStep(r.ok ? "name" : "blocked");
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }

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

  async function copy() {
    if (!wallet) return;
    await navigator.clipboard.writeText(wallet.address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const capOk = /^\d+(\.\d{1,2})?$/.test(cap) && Number(cap) >= 1 && Number(cap) <= 10000;

  async function grant() {
    if (!wallet || !capOk) return;
    setBusy(true);
    setError(null);
    setStep("granting");
    try {
      const k = await fetch("/api/budget/key", { method: "POST" });
      const agent = await k.json();
      if (!k.ok) throw new Error(agent.error);
      const expiry = Math.floor(Date.now() / 1000) + Number(months) * 30 * 86400;
      const g = await grantBudget(wallet, agent, parseUsd(cap), expiry);
      const r = await fetch("/api/budget", { method: "POST", body: JSON.stringify({ displayName: name, session: g.session, grantTx: g.tx }) });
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
      <div className="stack-lg">
        <h1 className="display" style={{ fontSize: "var(--t-title1)" }}>Start a gifting budget</h1>
        <p className="note">Minnly isn&apos;t taking new budgets yet. Check back soon.</p>
      </div>
    );

  return (
    <div className="stack-lg">
      <div className="stack">
        {STEP_NO[step] && <p className="foot" style={{ margin: 0 }}>Step {STEP_NO[step]} of 4</p>}
        <h1 className="display" style={{ fontSize: "var(--t-title1)" }}>Start a gifting budget</h1>
      </div>

      {step === "age" && (
        <form className="card stack" onSubmit={(e) => { e.preventDefault(); checkAge(); }}>
          <label className="field">
            <span>Date of birth</span>
            <input className="input" type="date" required value={dob} onChange={(e) => setDob(e.target.value)} />
          </label>
          <PillButton type="submit" disabled={!dob || busy || ready === null}>{busy ? "Checking…" : "Continue"}</PillButton>
        </form>
      )}

      {step === "blocked" && <p className="note">Minnly isn&apos;t available to you right now.</p>}

      {step === "name" && (
        <form className="card stack" onSubmit={(e) => { e.preventDefault(); openWallet(false); }}>
          <label className="field">
            <span>The name people see on your gifts</span>
            <input className="input" required maxLength={40} autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} placeholder="Mum, Uncle Seun, Ada" />
          </label>
          <p className="foot">Next, your device asks for Face ID, Touch ID or your screen lock. That creates a budget wallet only you control. There is no seed phrase to write down, and Minnly never holds your money.</p>
          <div className="row">
            <PillButton type="submit" disabled={!name.trim() || busy}>{busy ? "Waiting for your device…" : "Create my budget wallet"}</PillButton>
            <PillButton type="button" variant="ghost" chip={false} disabled={!name.trim() || busy} onClick={() => openWallet(true)}>I already have one</PillButton>
          </div>
        </form>
      )}

      {step === "fund" && wallet && (
        <section className="card stack">
          <h2 className="title3">Add USDT on Celo</h2>
          <p className="muted">Send USDT on the <strong>Celo</strong> network to your budget wallet, from MiniPay, Valora or an exchange that supports Celo withdrawals. USDT sent on another network will not arrive.</p>
          <div className="note" style={{ wordBreak: "break-all", fontFamily: "ui-monospace, monospace" }}>{wallet.address}</div>
          <div className="row">
            <PillButton variant="ghost" chip={false} onClick={copy}>{copied ? "Copied" : "Copy address"}</PillButton>
            <span className="foot" aria-live="polite">{balance === null ? "Checking balance…" : `Balance: ${formatUnits(balance, 6)} USDT`}</span>
          </div>
          <PillButton disabled={balance === null || balance < 1_000_000n} onClick={() => setStep("rules")}>
            {balance !== null && balance >= 1_000_000n ? "Continue" : "Waiting for at least 1 USDT"}
          </PillButton>
        </section>
      )}

      {(step === "rules" || step === "granting") && (
        <form className="card stack" onSubmit={(e) => { e.preventDefault(); grant(); }}>
          <h2 className="title3">Your limits</h2>
          <label className="field">
            <span>Most Minnly can send in a month (USD)</span>
            <input className="input" inputMode="decimal" required value={cap} onChange={(e) => setCap(e.target.value.replace(/[^0-9.]/g, ""))} aria-invalid={!capOk} aria-describedby="cap-help" />
          </label>
          <p id="cap-help" className="foot" style={{ margin: 0 }}>{capOk ? "Between 1 and 10,000 dollars." : "Enter an amount between 1 and 10,000, with at most two decimals."}</p>
          <div className="field">
            <span style={{ display: "block", fontSize: "var(--t-cap2)", fontWeight: 600, marginBottom: 8 }}>Keep the budget running for</span>
            <SelectMenu label="Budget length" value={months} options={MONTHS} onChange={setMonths} />
          </div>
          <p className="foot">Celo enforces these limits, not Minnly. The agent can only create Minnly gifts from this wallet, never more than your monthly limit, and you can switch it off in one step.</p>
          <PillButton type="submit" disabled={busy || !capOk}>{step === "granting" ? "Confirm on your device…" : "Set my budget"}</PillButton>
        </form>
      )}

      {error && <p className="note bad" role="alert">{error}</p>}
    </div>
  );
}
