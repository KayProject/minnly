"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useParams } from "next/navigation";
import { formatUnits, isAddress, type Address, type Hex } from "viem";
import { PillButton } from "@/ui/kit/PillButton";
import { SelectMenu } from "@/ui/kit/SelectMenu";
import { GiftPanel } from "@/ui/parts/GiftPanel";
import { CHAIN_ID, CORRIDORS, type Corridor } from "@/lib/chain/constants";
import { giftLink, newClaimKey, readFragment, Route, signClaim, signOpen } from "@/lib/gifts/claimKey";
import { formatUsd } from "@/lib/gifts/split";

type View = { id: Hex; amountUnits: string; message: string | null; from: string; status: string; expiresAt: string | null; claim: { route: string; token: string; txs: string[] } | null };
type Kind = "currency" | "gold" | "dollars" | "crypto" | "pass";
type Choice = { route: "currency"; corridor: Corridor } | { route: "gold" } | { route: "dollars" } | { route: "crypto"; token: "USDT" | "USDC" | "CELO" };
type Line = { token: string; units: string; decimals: number };
type Quote = { validUntil: string; receive: Line[]; terms: { route: Route; tokenOut?: Address; fee?: number; minOut?: string; localAmount?: string }; note?: string };

const CURRENCIES = (Object.keys(CORRIDORS) as Corridor[]).map((k) => ({ value: k, label: CORRIDORS[k].name, hint: k }));
const CRYPTO = [{ value: "USDT", label: "USDT" }, { value: "USDC", label: "USDC" }, { value: "CELO", label: "CELO" }];
const NAMES: Record<string, string> = { XAUT0: "oz of gold (XAUT0)", USDT: "USDT", USDC: "USDC", CELO: "CELO" };
const OPTIONS: [Kind, string, string][] = [
  ["currency", "My own money", "Naira, rupiah, reais or pesos"],
  ["gold", "Gold", "Real gold, held in your wallet"],
  ["dollars", "Dollars", "Kept as USDT"],
  ["crypto", "Send to my wallet or exchange", "USDT, USDC or CELO"],
  ["pass", "Pass it on", "Make it a gift for someone else"],
];

const ERRORS: Record<string, string> = {
  wrong_link: "This link doesn't open a gift. If someone passed a gift on to you, ask them for the newest link.",
  unsafe_address: "That address can't receive gifts. Use your own wallet or exchange deposit address.",
  bad_address: "That isn't a Celo wallet address. Check it and try again.",
  bad_signature: "This link no longer matches the gift. If it was passed on, the old link stops working.",
  not_claimable: "This gift has already been opened or returned.",
  no_quote: "There's no price for that choice right now. Try another choice, or again in a minute.",
  too_many_requests: "Too many tries in a short time. Wait a few minutes and try again.",
};
const explain = (code: string) => ERRORS[code] ?? "Something went wrong on our side. Your gift is safe and still waiting for you. Try again in a minute.";

function guessCurrency(): Corridor {
  const l = navigator.language;
  if (/-ID$/i.test(l)) return "IDRX";
  if (/-BR$/i.test(l)) return "wBRL";
  if (/-AR$/i.test(l)) return "wARS";
  if (/-CO$/i.test(l)) return "wCOP";
  if (/-MX$/i.test(l)) return "wMXN";
  return "cNGN";
}

const show = (r: Line) => {
  const n = Number(formatUnits(BigInt(r.units), r.decimals));
  const gold = r.token === "XAUT0";
  return `${n.toLocaleString(undefined, { maximumFractionDigits: gold ? 6 : 2, minimumFractionDigits: gold ? 4 : 2 })} ${NAMES[r.token] ?? r.token}`;
};
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

async function post<T>(path: string, data: unknown): Promise<T> {
  const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "server_error");
  return j as T;
}

const onHash = (fn: () => void) => {
  window.addEventListener("hashchange", fn);
  return () => window.removeEventListener("hashchange", fn);
};
const never = () => () => {};

declare global {
  interface Window {
    ethereum?: { isMiniPay?: boolean; request: (a: { method: string }) => Promise<string[]> };
  }
}

export function GiftPage() {
  const { id } = useParams<{ id: string }>();
  // The key lives in the part of the link after #, which never reaches any server.
  const key = useSyncExternalStore(onHash, () => readFragment(location.hash), () => undefined);
  const hasWallet = useSyncExternalStore(never, () => Boolean(window.ethereum), () => false);
  const minipay = useSyncExternalStore(never, () => Boolean(window.ethereum?.isMiniPay), () => false);
  const [proof, setProof] = useState<Hex | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind | null>(null);
  const [corridor, setCorridor] = useState<Corridor | null>(null);
  const [crypto, setCrypto] = useState<"USDT" | "USDC" | "CELO">("USDT");
  const [to, setTo] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ txs: string[]; receive: Line[] } | null>(null);
  const [passName, setPassName] = useState("");
  const [passLink, setPassLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Inside MiniPay the wallet is already there, so fill in its address.
  useEffect(() => {
    if (!minipay) return;
    window.ethereum?.request({ method: "eth_requestAccounts" }).then((a) => a[0] && setTo(a[0])).catch(() => {});
  }, [minipay]);

  // Prove the link to the server, then open the gift.
  useEffect(() => {
    if (!key || !id) return;
    let live = true;
    (async () => {
      try {
        const p = await signOpen(key, id as Hex);
        const v = await post<View>(`/api/claim/${id}/open`, { proof: p });
        if (!live) return;
        setProof(p);
        setView(v);
        setOpenError(null);
      } catch (e) {
        if (live) setOpenError(explain((e as Error).message));
      }
    })();
    return () => {
      live = false;
    };
  }, [key, id]);

  /** Every change of choice drops the old price and any half-finished confirmation. */
  function pick(next: { kind?: Kind; corridor?: Corridor; crypto?: "USDT" | "USDC" | "CELO" }) {
    setQuote(null);
    setConfirming(false);
    setError(null);
    if (next.kind) {
      setKind(next.kind);
      if (next.kind === "currency" && !corridor) setCorridor(guessCurrency());
    }
    if (next.corridor) setCorridor(next.corridor);
    if (next.crypto) setCrypto(next.crypto);
  }

  const choice = (): Choice | null =>
    kind === "currency" && corridor ? { route: "currency", corridor } : kind === "gold" ? { route: "gold" } : kind === "dollars" ? { route: "dollars" } : kind === "crypto" ? { route: "crypto", token: crypto } : null;

  // Live price for the chosen option, refreshed while the page is open.
  useEffect(() => {
    const c = choice();
    if (!c || !proof || view?.status !== "waiting") return;
    let live = true;
    const get = () =>
      post<Quote>(`/api/claim/${id}/quote`, { choice: c, proof })
        .then((q) => live && (setError(null), setQuote(q)))
        .catch((e) => live && setError(explain((e as Error).message)));
    get();
    const t = setInterval(get, 25_000);
    return () => {
      live = false;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, corridor, crypto, id, proof, view?.status]);

  async function useWallet() {
    try {
      const a = await window.ethereum?.request({ method: "eth_requestAccounts" });
      if (a?.[0]) setTo(a[0]);
    } catch {}
  }

  async function claim() {
    const c = choice();
    if (!c || !quote || !key || !isAddress(to)) return;
    setBusy(true);
    setError(null);
    try {
      const { giftsContract } = await fetch("/api/contract").then((r) => r.json());
      const t = quote.terms;
      const sig = await signClaim(key, giftsContract, CHAIN_ID, {
        id: id as Hex,
        route: t.route,
        to: to as Address,
        tokenOut: t.tokenOut,
        fee: t.fee,
        minOut: t.minOut ? BigInt(t.minOut) : undefined,
        localAmount: t.localAmount ? BigInt(t.localAmount) : undefined,
      });
      const j = await post<{ txs: string[] }>(`/api/claim/${id}`, { to, sig, choice: c, terms: t });
      setDone({ txs: j.txs, receive: quote.receive });
    } catch (e) {
      setError(explain((e as Error).message));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  async function passOn() {
    if (!key) return;
    setBusy(true);
    setError(null);
    try {
      const { giftsContract } = await fetch("/api/contract").then((r) => r.json());
      const next = newClaimKey();
      const sig = await signClaim(key, giftsContract, CHAIN_ID, { id: id as Hex, route: Route.Pass, newClaimKey: next.address });
      await post(`/api/claim/${id}/pass`, { newClaimKey: next.address, sig, name: passName || null });
      setPassLink(giftLink(location.origin, id as Hex, next.privateKey));
    } catch (e) {
      setError(explain((e as Error).message));
    } finally {
      setBusy(false);
    }
  }

  async function sharePass() {
    if (!passLink) return;
    if (navigator.share) await navigator.share({ title: "A gift for you", url: passLink }).catch(() => {});
    else {
      await navigator.clipboard.writeText(passLink);
      setCopied(true);
    }
  }

  if (key === undefined) return <p className="muted" aria-live="polite">Opening your gift…</p>;
  if (key === null) return <p className="note bad">This link is missing its last part, after the # sign. Ask the person who sent it for the whole link.</p>;
  if (openError) return <p className="note bad" role="alert">{openError}</p>;
  if (!view) return <p className="muted" aria-live="polite">Opening your gift…</p>;

  const amount = formatUsd(BigInt(view.amountUnits)).replace(/\.00$/, "");
  const panel = <GiftPanel amount={amount} from={view.from} message={view.message} />;

  if (done || view.status === "claimed")
    return (
      <div className="stack-lg">
        {panel}
        <section className="card stack">
          <h1 className="title2">It&apos;s yours</h1>
          {done ? (
            <ul style={{ margin: 0, paddingLeft: 20 }}>{done.receive.map((r) => <li key={r.token}><strong>{show(r)}</strong></li>)}</ul>
          ) : (
            <p className="muted">This gift has been opened.</p>
          )}
          {to && done && <p className="muted" style={{ margin: 0 }}>Sent to {short(to)}.</p>}
          {(done?.txs ?? view.claim?.txs ?? []).map((t) => <a key={t} href={`https://celoscan.io/tx/${t}`} rel="noreferrer" target="_blank">See the transaction on Celo</a>)}
        </section>
      </div>
    );
  if (view.status === "returned") return <div className="stack-lg">{panel}<p className="note">Nobody opened this gift within 60 days, so it went back to {view.from}.</p></div>;
  if (view.status === "passed") return <div className="stack-lg">{panel}<p className="note">This gift was passed on to someone else.</p></div>;
  if (view.status !== "waiting") return <div className="stack-lg">{panel}<p className="note">This gift is on its way. Open the link again in a minute.</p></div>;

  const addressError = to && !isAddress(to) ? "That isn't a Celo wallet address. It starts with 0x and has 42 characters." : null;
  const receiving = quote?.receive.map(show).join(" and ");

  return (
    <div className="stack-lg">
      {panel}
      <section className="stack">
        <h1 className="title2">What should it become?</h1>
        <div className="list" role="group" aria-label="Choices">
          {OPTIONS.map(([k, t, s]) => (
            <button key={k} type="button" className="item" aria-pressed={kind === k} disabled={busy} onClick={() => pick({ kind: k })}>
              <span><strong>{t}</strong><span className="sub">{s}</span></span>
              <span className="check" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>

      {kind === "currency" && corridor && <SelectMenu label="Currency" value={corridor} options={CURRENCIES} onChange={(v) => pick({ corridor: v as Corridor })} />}
      {kind === "crypto" && <SelectMenu label="Token" value={crypto} options={CRYPTO} onChange={(v) => pick({ crypto: v as "USDT" | "USDC" | "CELO" })} />}

      {kind === "pass" ? (
        <section className="card stack">
          {passLink ? (
            <>
              <h2 className="title3">Passed on</h2>
              <p className="muted">Send this link to them privately: whoever opens it can claim the gift. Your old link no longer works.</p>
              <div className="note" style={{ wordBreak: "break-all" }}>{passLink}</div>
              <PillButton chip={false} onClick={sharePass}>{copied ? "Copied" : "Share link"}</PillButton>
            </>
          ) : (
            <>
              <label className="field"><span>Who is it for? (optional)</span><input className="input" maxLength={60} value={passName} onChange={(e) => setPassName(e.target.value)} /></label>
              <p className="foot" style={{ margin: 0 }}>You&apos;ll get a new link to send them. This link stops working once you do.</p>
              <PillButton disabled={busy} onClick={passOn}>{busy ? "Passing on…" : "Pass it on"}</PillButton>
            </>
          )}
        </section>
      ) : kind ? (
        <section className="card stack">
          <h2 className="title3">You&apos;ll receive</h2>
          {quote ? (
            <ul style={{ margin: 0, paddingLeft: 20 }}>{quote.receive.map((r) => <li key={r.token}><strong>{show(r)}</strong></li>)}</ul>
          ) : (
            !error && <p className="muted" aria-live="polite">Getting a live price…</p>
          )}
          {quote?.note === "no_depth" && corridor && <p className="foot">There isn&apos;t enough {CORRIDORS[corridor].name} on offer right now, so this arrives as USDT. You can convert it later.</p>}
          {quote && quote.receive.length > 1 && <p className="foot">Only part of it can be converted right now. The rest arrives as USDT.</p>}

          {!confirming ? (
            <>
              <label className="field">
                <span>{minipay ? "Your MiniPay wallet" : "Your Celo wallet address"}</span>
                <input
                  className="input"
                  value={to}
                  onChange={(e) => setTo(e.target.value.trim())}
                  placeholder="0x…"
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  readOnly={minipay && isAddress(to)}
                  aria-invalid={Boolean(addressError)}
                  aria-describedby="to-help"
                />
              </label>
              {addressError ? (
                <p id="to-help" className="foot" style={{ margin: 0, color: "var(--accent-text)" }}>{addressError}</p>
              ) : kind === "crypto" ? (
                <p id="to-help" className="foot" style={{ margin: 0 }}>Sending to an exchange? Check it accepts {crypto} on the Celo network. Tokens sent to an address that doesn&apos;t support Celo can be lost.</p>
              ) : null}
              {!minipay && hasWallet && <PillButton chip={false} variant="ghost" onClick={useWallet}>Use my wallet</PillButton>}
              <PillButton disabled={!quote || !isAddress(to)} onClick={() => setConfirming(true)}>Continue</PillButton>
            </>
          ) : (
            <div className="stack">
              <p className="note" style={{ margin: 0 }}>
                <strong>{receiving}</strong> goes to <strong style={{ fontFamily: "ui-monospace, monospace" }}>{short(to)}</strong>. Once sent, it can&apos;t be undone.
              </p>
              <div className="row">
                <PillButton disabled={busy} onClick={claim}>{busy ? "Sending to your wallet…" : "Yes, send it"}</PillButton>
                <PillButton chip={false} variant="ghost" disabled={busy} onClick={() => setConfirming(false)}>Change</PillButton>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {error && <p className="note bad" role="alert">{error}</p>}
      {view.expiresAt && <p className="foot">If nobody opens this gift by {new Date(view.expiresAt).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}, it goes back to {view.from} in full.</p>}
    </div>
  );
}
