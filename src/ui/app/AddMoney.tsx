"use client";
/* eslint-disable @next/next/no-img-element -- small local wallet marks at fixed sizes */
import { useEffect, useRef, useState } from "react";
import { erc20Abi, formatUnits, type Address } from "viem";
import { PillButton } from "@/ui/kit/PillButton";
import { AppShell, HeroHead, StepNav, type MenuItem } from "./AppShell";
import { Keypad, KeypadAmount, pressKey } from "./Keypad";
import { Outcome } from "./Outcome";
import { publicClient } from "@/lib/chain/public";
import { USDT } from "@/lib/chain/constants";
import "./add-money.css";

type Source = "minipay" | "valora" | "other";
const SOURCES: { id: Source; name: string; line: string; mark: string }[] = [
  { id: "minipay", name: "MiniPay", line: "From your MiniPay balance", mark: "/marks/minipay.webp" },
  { id: "valora", name: "Valora", line: "From your Valora wallet", mark: "/marks/valora.webp" },
  { id: "other", name: "Another wallet or exchange", line: "Binance, Bybit or any other app", mark: "/marks/usdt.svg" },
];

const money = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

/**
 * Adding money in three steps: how much, where from, then how to send it.
 * The last step watches the budget's USDT balance and shows the money once it lands.
 */
export function AddMoney({ address, min = 0, hint, menu, onClose, onAdded }: {
  address: string;
  /** Smallest amount that makes sense here, in dollars (setup needs enough to reach $2). */
  min?: number;
  /** The line under the amount when nothing is wrong. */
  hint: string;
  menu?: MenuItem[];
  onClose: () => void;
  onAdded: () => void;
}) {
  const [stage, setStage] = useState<"amount" | "from" | "send">("amount");
  const [keys, setKeys] = useState(min > 0 ? money(min) : "");
  const [source, setSource] = useState<Source | null>(null);
  const [sure, setSure] = useState(false);
  const [copied, setCopied] = useState(false);
  const [received, setReceived] = useState<number | null>(null);
  const start = useRef<bigint | null>(null);

  const n = Number(keys || "0");
  const short = min > 0 && n < min;
  const amt = money(n);

  // On the send step, read the balance every 5 seconds and compare it with where it stood on arrival.
  useEffect(() => {
    if (stage !== "send") return;
    let live = true;
    const read = () =>
      publicClient().readContract({ address: USDT, abi: erc20Abi, functionName: "balanceOf", args: [address as Address] })
        .then((b) => {
          if (!live) return;
          if (start.current === null) start.current = b;
          else if (b > start.current) setReceived(Number(formatUnits(b - start.current, 6)));
        })
        .catch(() => {});
    read();
    const t = setInterval(read, 5000);
    return () => { live = false; clearInterval(t); };
  }, [stage, address]);

  async function copy() {
    await navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  if (received !== null)
    return <Outcome tone="ok" amount={money(received)} title="Added to your budget" body="It's ready for your next gift." onClose={onAdded} />;

  if (stage === "amount")
    return (
      <AppShell gift="none" step="add-amount" menu={menu}
        nav={<StepNav label="Add money" n={1} total={3} onBack={onClose} />}
        hero={
          <div className="kp-hero">
            <span className="kp-to am-to">To your Minnly budget</span>
            <KeypadAmount keys={keys} />
            <p className={`kp-left${short ? " is-over" : ""}`}>{short ? `Add at least $${money(min)} to start` : hint}</p>
          </div>
        }
        actions={<PillButton disabled={!n || short} onClick={() => setStage("from")}>Continue</PillButton>}>
        <Keypad onPress={(k) => setKeys((v) => pressKey(v, k))} />
      </AppShell>
    );

  if (stage === "from")
    return (
      <AppShell gift="none" step="add-from" menu={menu}
        nav={<StepNav label="Add money" n={2} total={3} onBack={() => setStage("amount")} />}
        hero={<HeroHead title="Where is it coming from?" sub={`Pick where you'll send the $${amt} from.`} />}>
        <div className="am-list" role="list">
          {SOURCES.map((s) => (
            <button key={s.id} type="button" role="listitem" className="am-source" onClick={() => { setSource(s.id); setSure(false); setStage("send"); }}>
              <img src={s.mark} alt="" width={40} height={40} />
              <span><b>{s.name}</b><small>{s.line}</small></span>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M13.1717 12.0007L8.22192 7.05093L9.63614 5.63672L16.0001 12.0007L9.63614 18.3646L8.22192 16.9504L13.1717 12.0007Z" /></svg>
            </button>
          ))}
        </div>
      </AppShell>
    );

  const app = source === "valora" ? "Valora" : "MiniPay";
  const other = source === "other";
  const ready = !other || sure;
  return (
    <AppShell gift="none" step="add-send" menu={menu}
      nav={<StepNav label="Add money" n={3} total={3} onBack={() => { start.current = null; setStage("from"); }} />}
      hero={<HeroHead title={`Send $${amt}`} sub={other ? "Send it to your Minnly address." : `Send it from ${app} to your Minnly address.`} />}
      actions={ready ? <PillButton onClick={copy}>{copied ? "Address copied" : "Copy your Minnly address"}</PillButton> : undefined}>
      <div className="am-send">
        {other ? (
          <div className="am-warn" role="note">
            <dl className="am-facts">
              <div><img src="/marks/usdt.svg" alt="" width={40} height={40} /><dt>Token</dt><dd>USDT</dd></div>
              <div><img src="/marks/celo.svg" alt="" width={40} height={40} /><dt>Network</dt><dd>Celo</dd></div>
            </dl>
            <p>Any other token or network won&apos;t arrive. Exchanges take a fee, so make sure ${amt} lands.</p>
            <label className="am-check">
              <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />
              <span>I&apos;m sending USDT on Celo</span>
            </label>
          </div>
        ) : (
          <ol className="am-steps">
            <li>Copy your Minnly address below.</li>
            <li>Open {app} and tap Send.</li>
            <li>Paste the address and send ${amt} in USDT.</li>
          </ol>
        )}
        {ready && (
          <div className="ap-group">
            <span className="ap-label">Your Minnly address</span>
            <p className="ap-key">{address}</p>
          </div>
        )}
      </div>
    </AppShell>
  );
}
