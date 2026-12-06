"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useParams } from "next/navigation";
import { formatUnits, isAddress, type Address, type Hex } from "viem";
import { PillButton } from "@/ui/kit/PillButton";
import { previewAt } from "@/lib/preview";
import { SelectMenu } from "@/ui/kit/SelectMenu";
import { AppShell, HeroHead, StepNav } from "@/ui/app/AppShell";
import { Details } from "@/ui/app/Sheet";
import { Loading } from "@/ui/app/Loading";
import { HoldButton } from "@/ui/kit/HoldButton";
import { Outcome, type OutcomeTone } from "@/ui/app/Outcome";
import { AssetMark, AssetStack, type Asset } from "@/ui/parts/AssetMark";
import { QuoteCard, type Place, type QuoteRow } from "@/ui/app/QuoteCard";
import { CHAIN_ID, CORRIDORS, type Corridor } from "@/lib/chain/constants";
import { giftLink, newClaimKey, readFragment, Route, signClaim, signOpen } from "@/lib/gifts/claimKey";
import { formatUsd } from "@/lib/gifts/split";

type View = { id: Hex; amountUnits: string; message: string | null; from: string; status: string; expiresAt: string | null; claim: { route: string; token: string; txs: string[] } | null };
type Step = "open" | "choose" | "details" | "confirm";
type Kind = "currency" | "gold" | "dollars" | "crypto" | "pass";
type Choice = { route: "currency"; corridor: Corridor } | { route: "gold" } | { route: "dollars" } | { route: "crypto"; token: "USDT" | "USDC" | "CELO" };
type Line = { token: string; units: string; decimals: number };
type Quote = { validUntil: string; receive: Line[]; terms: { route: Route; tokenOut?: Address; fee?: number; minOut?: string; localAmount?: string }; note?: string };

const CORRIDOR_LIST = Object.keys(CORRIDORS) as Corridor[];
const CURRENCIES = CORRIDOR_LIST.map((k) => ({ value: k, label: CORRIDORS[k].name, icon: <AssetMark asset={{ flag: k }} size={24} /> }));
const CRYPTO = (["USDT", "USDC", "CELO"] as const).map((t) => ({ value: t, label: t, icon: <AssetMark asset={{ token: t }} size={24} /> }));
const ISO: Record<string, string> = { cNGN: "NGN", IDRX: "IDR", wBRL: "BRL", wARS: "ARS", wCOP: "COP", wMXN: "MXN" };
const OPTIONS: { kind: Kind; title: string; mark: (c: Corridor) => Asset; more?: Asset[]; sub?: string }[] = [
  { kind: "currency", title: "My own money", mark: (c) => ({ flag: c }), more: CORRIDOR_LIST.map((k) => ({ flag: k })) },
  { kind: "gold", title: "Gold", mark: () => ({ gold: true }), sub: "Real gold, yours to keep" },
  { kind: "dollars", title: "Dollars", mark: () => ({ flag: "USD" }), sub: "Holds its value" },
  { kind: "crypto", title: "Crypto", mark: () => ({ wallet: true }), more: [{ token: "USDT" }, { token: "USDC" }, { token: "CELO" }] },
  { kind: "pass", title: "Pass it on", mark: () => ({ gift: true }), sub: "Gift it to someone else" },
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

/** Plain money words: ₦28,983.32, $20.00, 0.0054 oz of gold. Token names only for someone who chose crypto. */
const show = (r: Line, asCrypto = false) => {
  const n = Number(formatUnits(BigInt(r.units), r.decimals));
  if (r.token === "XAUT0") return `${n.toLocaleString(undefined, { maximumFractionDigits: 6, minimumFractionDigits: 4 })} oz of gold`;
  if (asCrypto) return `${n.toLocaleString(undefined, { maximumFractionDigits: r.token === "CELO" ? 4 : 2, minimumFractionDigits: 2 })} ${r.token}`;
  const iso = ISO[r.token] ?? (r.token === "USDT" || r.token === "USDC" ? "USD" : null);
  if (!iso) return `${n.toLocaleString(undefined, { maximumFractionDigits: 4 })} ${r.token}`;
  return n.toLocaleString(undefined, { style: "currency", currency: iso, currencyDisplay: "narrowSymbol" });
};
const PLACES: Record<Corridor, Place> = {
  cNGN: { src: "/places/ng.webp", label: "Lagos" },
  IDRX: { src: "/places/id.webp", label: "Jakarta" },
  wBRL: { src: "/places/br.webp", label: "Rio de Janeiro" },
  wARS: { src: "/places/ar.webp", label: "Buenos Aires" },
  wCOP: { src: "/places/co.webp", label: "Bogotá" },
  wMXN: { src: "/places/mx.webp", label: "Mexico City" },
};
const money = (n: number, iso: string, digits?: number) => n.toLocaleString(undefined, { style: "currency", currency: iso, currencyDisplay: "narrowSymbol", maximumFractionDigits: digits });
/** How much of what they get, per dollar of the gift (or dollars per unit, for gold and CELO). */
function rateOf(r: Line, usd: number): string {
  const n = Number(formatUnits(BigInt(r.units), r.decimals));
  if (!n || !usd) return "";
  if (ISO[r.token]) return `${money(n / usd, ISO[r.token], 2)} per $1`;
  if (r.token === "XAUT0") return `${money(usd / n, "USD", 0)} per oz`;
  if (r.token === "CELO") return `${money(usd / n, "USD", 3)} per CELO`;
  return "1 to 1 with the dollar";
}
/** What the gift is actually paid out in, for the details panel. */
const paidAs = (r: Line) => (r.token === "XAUT0" ? "XAUt0 (Tether Gold)" : r.token);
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
  const [step, setStep] = useState<Step>("open");
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  // Each new step moves focus to its heading, so screen readers announce it.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    heading.current?.focus();
    window.scrollTo({ top: 0 });
  }, [step]);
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
    if (step === "confirm") setStep("details");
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

  // Preview only: jump straight to a step or a choice once the gift has opened.
  const jumped = useRef(false);
  useEffect(() => {
    const at = previewAt();
    if (!at || !view || jumped.current) return;
    jumped.current = true;
    queueMicrotask(() => {
      if (at === "choose") setStep("choose");
      else if (["currency", "gold", "dollars", "crypto", "pass"].includes(at)) { pick({ kind: at as Kind }); setStep("details"); }
      else if (at === "confirm") { pick({ kind: "gold" }); setTo("0x1111111111111111111111111111111111111111"); setStep("confirm"); }
      else if (at === "received") { pick({ kind: "gold" }); setDone({ txs: ["0x" + "ab".repeat(32)], receive: [{ token: "XAUT0", units: "5400", decimals: 6 }] }); }
      else if (at === "passlink") { pick({ kind: "pass" }); setStep("details"); setPassLink(location.href); }
      else if (["returned", "passed", "sending"].includes(at)) setView({ ...view, status: at === "sending" ? "scheduled" : at });
      else if (at === "error") setOpenError(explain("bad_signature"));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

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
      setStep("details");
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

  type Screen = { gift?: "closed" | "open" | "none"; at?: string; nav?: React.ReactNode; actions?: React.ReactNode; hero?: React.ReactNode };
  const shell = (children: React.ReactNode, o: Screen = {}) => (
    <AppShell gift={o.gift ?? "closed"} step={o.at ?? "status"} nav={o.nav} actions={o.actions} hero={o.hero}>
      {children}
    </AppShell>
  );
  const state = (tone: OutcomeTone, t: string, line: React.ReactNode, at?: string, amt?: string, extra?: React.ReactNode, actions?: React.ReactNode) =>
    <Outcome key={at} tone={tone} title={t} body={line} amount={amt} actions={actions}>{extra}</Outcome>;
  if (key === undefined) return shell(<Loading show label="Opening your gift" />, { gift: "none" });
  if (key === null) return state("bad", "This link isn't complete", "It's missing its last part, after the # sign. Ask the person who sent it for the whole link.", "nokey");
  if (openError) return state("bad", "This gift won't open", openError, "openerror");
  if (!view) return shell(<Loading show label="Opening your gift" />, { gift: "none" });

  const amount = formatUsd(BigInt(view.amountUnits)).replace(/\.00$/, "");
  const expires = view.expiresAt && new Date(view.expiresAt).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  const asCrypto = kind === "crypto";
  const reveal = (
    <div className="ap-head ap-hero-head">
      <p className="ap-eyebrow">A gift from {view.from}</p>
      <div className="ap-figure is-red"><strong>${amount}</strong></div>
      {view.message && <p className="ap-message">{view.message}</p>}
    </div>
  );
  const details = (rows: React.ReactNode) => <Details>{rows}</Details>;

  if (done || view.status === "claimed") {
    const txs = done?.txs ?? view.claim?.txs ?? [];
    return state("ok", "It's yours", `From ${view.from}${done ? ", now in your wallet." : ". This gift has been opened."}`, "done", amount, (
      <section className="ap-group" aria-label="Received">
        {done && <ul className="ap-rows">{done.receive.map((r) => <li className="ap-row" key={r.token}><span className="ap-row-t"><strong>{show(r, asCrypto)}</strong></span><span className="ap-row-v">In your wallet</span></li>)}</ul>}
        {txs.length > 0 && details(
          <>
            {done && <p>Paid out on the Celo network as {done.receive.map(paidAs).join(" and ")}{to ? <> to <code>{short(to)}</code></> : null}.</p>}
            {txs.map((t) => <a key={t} className="ap-link" href={`https://celoscan.io/tx/${t}`} rel="noreferrer" target="_blank">See the transaction</a>)}
          </>,
        )}
      </section>
    ));
  }
  if (view.status === "returned") return state("done", `It went back to ${view.from}`, "Nobody opened this gift within 60 days, so it went back in full.", "returned", amount);
  if (view.status === "passed") return state("done", "Passed on", `This gift from ${view.from} was passed on to someone else. Only their new link opens it now.`, "passed", amount);
  if (view.status !== "waiting") return state("wait", "On its way", `This gift from ${view.from} is still being sent. Open the link again in a minute.`, "sending", amount);

  if (step === "open")
    return shell(
      <>
        {expires && <p className="ap-quiet">If nobody opens this gift by {expires}, it goes back to {view.from} in full.</p>}
      </>,
      { at: "open", hero: reveal, actions: <PillButton onClick={() => setStep("choose")}>Choose what it becomes</PillButton> },
    );

  const addressError = to && !isAddress(to) ? "That isn't a wallet address. It starts with 0x and has 42 characters." : null;
  const receiving = quote?.receive.map((r) => show(r, asCrypto)).join(" and ");
  const option = OPTIONS.find((o) => o.kind === kind);
  const here = corridor ?? "cNGN";
  const n = step === "choose" ? 1 : step === "details" ? 2 : 3;
  const total = kind === "pass" ? 2 : 3;
  const nav = (target?: Step) => (
    <StepNav label="Your gift" n={n} total={total} disabled={busy} onBack={target ? () => { setError(null); setStep(target); } : undefined} />
  );
  const title = (t: string, sub?: string) => <HeroHead eyebrow={`$${amount} from ${view.from}`} title={t} sub={sub} headingRef={heading} />;

  if (step === "choose")
    return shell(
      <>
        <div className="ap-choices" role="radiogroup" aria-label="What should it become?">
          {OPTIONS.map((o) => (
            <button key={o.kind} type="button" role="radio" className="ap-choice has-mark" aria-checked={kind === o.kind} onClick={() => pick({ kind: o.kind })}>
              <AssetMark asset={o.mark(here)} />
              <span className="ap-choice-t">
                {o.title}
                {o.more ? <AssetStack assets={o.more} size={18} /> : o.sub ? <small>{o.sub}</small> : null}
              </span>
              <span className="ap-dot" aria-hidden="true" />
            </button>
          ))}
        </div>
      </>,
      { gift: "none", at: "choose", hero: title("What should it become?", "You can only choose once."), nav: nav("open"), actions: <PillButton disabled={!kind} onClick={() => setStep("details")}>Continue</PillButton> },
    );

  if (kind === "pass" && passLink)
    return state("ok", "Passed on", "Send this link to them privately. Whoever opens it can claim the gift, and your old link no longer works.", "passlink", amount,
      <p className="ap-key">{passLink}</p>,
      <PillButton onClick={sharePass}>{copied ? "Copied" : "Share link"}</PillButton>);
  if (kind === "pass")
    return shell(
      (
        <>
          <form id="pass" className="ap-group" onSubmit={(e) => e.preventDefault()}>
            <label className="ap-group"><span className="ap-label">Who is it for? (optional)</span><input className="ap-input" maxLength={60} value={passName} onChange={(e) => setPassName(e.target.value)} /></label>
          </form>
          {error && <p className="ap-error" role="alert">{error}</p>}
        </>
      ),
      {
        gift: "none",
        hero: title("Pass it on", "You'll get a new link to send them. This link stops working once you do."),
        at: "pass",
        nav: nav("choose"),
        actions: <HoldButton busy={busy} busyLabel="Passing it on" onConfirm={passOn}>Hold to pass it on</HoldButton>,
      },
    );

  if (step === "confirm" && quote && isAddress(to))
    return shell(
      <>
        <ul className="ap-rows">
          <li className="ap-row"><span className="ap-row-t">You&apos;ll receive</span><span className="ap-row-v"><strong>{receiving}</strong></span></li>
          <li className="ap-row"><span className="ap-row-t">As</span><span className="ap-row-v ap-row-mark">{option && <AssetMark asset={option.mark(here)} size={20} />}{kind === "currency" && corridor ? CORRIDORS[corridor].name : option?.title}</span></li>
          <li className="ap-row"><span className="ap-row-t">To</span><span className="ap-row-v"><code>{short(to)}</code></span></li>
        </ul>
        {error && <p className="ap-error" role="alert">{error}</p>}
        {details(<p>Paid out on the Celo network as {quote.receive.map(paidAs).join(" and ")}. The network fee is paid by Minnly.</p>)}
      </>,
      { gift: "none", at: "confirm", hero: title("Send it", "Once sent, it can't be undone."), nav: nav("details"), actions: <HoldButton busy={busy} busyLabel="Sending to your wallet" onConfirm={claim}>Hold to send it</HoldButton> },
    );

  const usd = Number(view.amountUnits) / 1e6;
  const place: Place =
    kind === "currency" ? PLACES[here] : kind === "gold" ? { src: "/marks/gold.webp", label: "Gold", mark: true } : kind === "crypto" ? { src: `/marks/${crypto.toLowerCase()}.svg`, label: crypto, mark: true } : { src: "/places/us.webp", label: "New York" };
  const quoteRows: QuoteRow[] = quote
    ? [
        { label: "You get", value: receiving ?? "", strong: true },
        { label: "Rate", value: rateOf(quote.receive[0], usd), wide: true },
        { label: "Price", value: "Live" },
        { label: "Arrives", value: "In seconds" },
      ]
    : [];
  const detailTitle = kind === "currency" ? "Which currency?" : kind === "crypto" ? "Which token?" : kind === "gold" ? "Gold" : "Dollars";
  return shell(
    <>
      {kind === "currency" && corridor && <SelectMenu label="Currency" value={corridor} options={CURRENCIES} onChange={(v) => pick({ corridor: v as Corridor })} />}
      {kind === "crypto" && <SelectMenu label="Token" value={crypto} options={CRYPTO} onChange={(v) => pick({ crypto: v as "USDT" | "USDC" | "CELO" })} />}

      <QuoteCard
        place={place}
        loading={!quote && !error}
        rows={quoteRows}
        note={quote?.note === "no_depth" && corridor ? `There isn't enough ${CORRIDORS[corridor].name} on offer right now, so this arrives in dollars.` : quote && quote.receive.length > 1 ? "Only part of it can be changed right now. The rest arrives in dollars." : null}
      />

      <form id="to" className="ap-group" onSubmit={(e) => { e.preventDefault(); if (quote && isAddress(to)) setStep("confirm"); }}>
        <label className="ap-group">
          <span className="ap-label">{minipay ? "Your MiniPay wallet" : "Your wallet address"}</span>
          <input
            className="ap-input is-mono"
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
        <p id="to-help" className={`ap-hint is-two${addressError ? " is-bad" : ""}`}>
          {addressError ?? (asCrypto ? `Sending to an exchange? Check it accepts ${crypto} on the Celo network, or the tokens can be lost.` : "MiniPay and Valora wallets both work.")}
        </p>
      </form>
      {error && <p className="ap-error" role="alert">{error}</p>}
      {!asCrypto && details(<p>Minnly pays out on the Celo network, so any Celo wallet can receive it.{quote ? <> This one arrives as {quote.receive.map(paidAs).join(" and ")}.</> : null}</p>)}
    </>,
    {
      gift: "none",
      at: "details",
      hero: title(detailTitle),
      nav: nav("choose"),
      actions: (
        <>
          <PillButton type="submit" form="to" disabled={!quote || !isAddress(to)}>Continue</PillButton>
          {!minipay && hasWallet && <PillButton chip={false} className="pill-soft" onClick={useWallet}>Use my wallet</PillButton>}
        </>
      ),
    },
  );
}
