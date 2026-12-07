"use client";
import { useState } from "react";
import QRCode from "qrcode";
import { formatUsd } from "@/lib/gifts/split";
import "./ticket.css";

export type TicketGift = {
  id: string;
  person: string;
  amount_units: string;
  status: string;
  due_at: string;
  created_at?: string;
  route?: string | null;
  delivery?: Partial<Record<"email" | "whatsapp", string>> | null;
  times?: Partial<Record<string, string>> | null;
};

const ROUTE: Record<string, string> = { currency: "their own currency", bank: "naira to their bank", gold: "gold", dollars: "dollars", crypto: "crypto" };
const first = (...xs: (string | undefined | null)[]) => xs.filter(Boolean).sort()[0] as string | undefined;

/** Where the gift stands now, in one line, with the time it got there. */
function status(g: TicketGift): { title: string; at?: string; bad?: boolean } {
  const t = g.times ?? {};
  const delivered = first(t.emailed, t.whatsapped);
  switch (g.status) {
    case "scheduled": return { title: `Saved for ${g.person}`, at: g.created_at };
    case "claimed": return { title: `Opened by ${g.person}`, at: t.claimed };
    case "passed": return { title: `Passed on by ${g.person}`, at: t.passed };
    case "returned": return { title: "Came back to you", at: t.returned };
    case "failed": return { title: "Not sent", at: t.failed, bad: true };
    default: return delivered ? { title: `Delivered to ${g.person}`, at: delivered } : { title: `Sent to ${g.person}`, at: t.sent };
  }
}

/**
 * A gift as a ticket: its status, ID, amount, date and time and who it went to above the tear; below it,
 * a code to scan while the gift waits, otherwise the gift number. `link` fetches the gift link only when asked.
 */
export function GiftTicket({ gift: g, link }: { gift: TicketGift; link?: () => Promise<string> }) {
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const s = status(g);
  const at = new Date(s.at ?? g.due_at);
  const ref = g.id.replace(/-/g, "").slice(0, 8).toUpperCase();
  const opened = g.status === "claimed" || g.status === "passed";
  const d = g.delivery ?? {};
  const via = [d.email === "sent" && "Email", d.whatsapp === "sent" && "WhatsApp"].filter(Boolean).join(" and ");

  async function showCode() {
    if (!link) return;
    setBusy(true);
    setErr(false);
    try {
      setCode(await QRCode.toString(await link(), { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#121212", light: "#0000" } }));
    } catch {
      setErr(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="tk" aria-label={`Gift to ${g.person}`}>
      <div className="tk-main">
        <img className="tk-pic" src={opened ? "/gift/open-sm.webp" : "/gift/closed-sm.webp"} alt="" width={72} height={72} />
        <h2 className={`tk-title${s.bad ? " is-bad" : ""}`}>{s.title}</h2>
        {g.route && opened && <p className="tk-sub">Taken as {ROUTE[g.route] ?? g.route}</p>}
        <dl className="tk-rows">
          <div><dt>Gift ID</dt><dd className="tk-num">{ref}</dd></div>
          <div><dt>Amount</dt><dd className="tk-num">${formatUsd(BigInt(g.amount_units))}</dd></div>
          <div><dt>Date</dt><dd>{at.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</dd></div>
          <div><dt>Time</dt><dd className="tk-num">{at.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</dd></div>
        </dl>
        <div className="tk-chip">
          <span className="tk-chip-t"><span>{g.person}</span>{via && <small>By {via}</small>}</span>
        </div>
      </div>
      <div className="tk-tear" aria-hidden="true" />
      <div className="tk-stub">
        {g.status === "waiting" && link ? (
          code ? (
            <figure className="tk-qr">
              <div className="tk-qr-code" role="img" aria-label={`Code that opens the gift for ${g.person}`} dangerouslySetInnerHTML={{ __html: code }} />
              <figcaption>{g.person} can scan this to open the gift. Show it only to them.</figcaption>
            </figure>
          ) : (
            <button type="button" className="tk-show" onClick={showCode} disabled={busy}>{busy ? "Getting the code" : "Show code"}</button>
          )
        ) : (
          <p className="tk-ref">{ref.replace(/(.{4})/, "$1 ")}</p>
        )}
        {err && <p className="tk-err" role="alert">{"That didn't load. Try again in a minute."}</p>}
      </div>
    </article>
  );
}
