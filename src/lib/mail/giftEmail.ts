/** The gift email: subject, HTML and plain text. No network here. */

export type GiftEmailInput = {
  name: string;
  from: string;
  message: string | null;
  link: string;
  days: number;
  stopUrl: string;
  postal: string;
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
/** Header-safe: no line breaks, so a name can never add a header. */
export const oneLine = (s: string, max = 80) => s.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export function giftEmail(p: GiftEmailInput) {
  const from = oneLine(p.from, 40);
  const name = oneLine(p.name, 60);
  const days = Math.max(1, Math.floor(p.days));
  const subject = `${from} sent you something`;
  const lines = {
    hi: `Hi ${name},`,
    sent: `${from} sent you a gift through Minnly.`,
    choose: "When you open it, you choose what it becomes, or pass it on to someone else.",
    open: "Open your gift",
    keep: `This link is only for you, so please don't forward it. If it isn't opened within ${days} days, the gift goes back to ${from}.`,
    why: `Minnly sent this for ${from}.`,
    stop: "Stop these emails",
  };
  const quote = p.message?.trim() ? p.message.trim().slice(0, 280) : null;

  const text = [
    lines.hi, "", lines.sent, ...(quote ? ["", `"${quote}"`, `- ${from}`] : []), "", lines.choose, "",
    `${lines.open}: ${p.link}`, "", lines.keep, "", `${lines.why} ${lines.stop}: ${p.stopUrl}`, p.postal,
  ].join("\n");

  const para = "margin:0 0 16px";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#222222">
<div style="max-width:560px">
<p style="${para}">${esc(lines.hi)}</p>
<p style="${para}">${esc(lines.sent)}</p>
${quote ? `<p style="${para}">&ldquo;${esc(quote)}&rdquo;<br>&ndash; ${esc(from)}</p>` : ""}
<p style="${para}">${esc(lines.choose)}</p>
<p style="${para}"><a href="${esc(p.link)}" style="color:#1a56c4">${esc(lines.open)}</a></p>
<p style="${para}">${esc(lines.keep)}</p>
<p style="margin:24px 0 0;color:#777777;font-size:12px;line-height:16px">${esc(lines.why)} <a href="${esc(p.stopUrl)}" style="color:#777777">${esc(lines.stop)}</a> &middot; ${esc(p.postal)}</p>
</div></body></html>`;

  return { subject, text, html };
}

/** A plain address check: one @, a dot in the domain, no spaces, at most 254 characters. */
export function readEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const e = raw.trim().toLowerCase();
  return e.length <= 254 && /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/.test(e) ? e : null;
}
