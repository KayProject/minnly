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
  const subject = `${from} sent you a gift`;
  const lines = {
    hi: `Hi ${name},`,
    sent: `${from} sent you a gift with Minnly.`,
    choose: "Open it to choose what it becomes: money in your own currency, gold, dollars or crypto. You can also pass it on to someone else.",
    keep: `The link is for you alone, so don't forward it. If it isn't opened within ${days} days, the gift goes back to ${from}.`,
    why: `You got this email because ${from} sent you a gift on Minnly.`,
    stop: "Stop emails from Minnly",
  };
  const quote = p.message?.trim() ? p.message.trim().slice(0, 280) : null;

  const text = [
    lines.hi, "", lines.sent, ...(quote ? ["", `"${quote}"`, `- ${from}`] : []), "", lines.choose, "",
    `Open your gift: ${p.link}`, "", lines.keep, "", "--", lines.why, `${lines.stop}: ${p.stopUrl}`, p.postal,
  ].join("\n");

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#121212;font-family:Poppins,Helvetica,Arial,sans-serif;color:#121212">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#121212"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fbfaf9;border-radius:16px"><tr><td style="padding:32px 24px;font-size:16px;line-height:24px">
<p style="margin:0 0 16px">${esc(lines.hi)}</p>
<p style="margin:0 0 16px">${esc(lines.sent)}</p>
${quote ? `<blockquote style="margin:0 0 16px;padding:12px 16px;border-left:4px solid #dd0426;background:#f1f0ee;border-radius:8px"><p style="margin:0">${esc(quote)}</p><p style="margin:8px 0 0;color:#6b6967">${esc(from)}</p></blockquote>` : ""}
<p style="margin:0 0 24px">${esc(lines.choose)}</p>
<p style="margin:0 0 24px"><a href="${esc(p.link)}" style="display:inline-block;padding:12px 24px;background:#dd0426;color:#ffffff;text-decoration:none;border-radius:999px;font-weight:600">Open your gift</a></p>
<p style="margin:0;color:#6b6967;font-size:14px;line-height:20px">${esc(lines.keep)}</p>
</td></tr></table>
<p style="max-width:480px;margin:16px auto 0;color:#b5b3b0;font-size:12px;line-height:16px">${esc(lines.why)} <a href="${esc(p.stopUrl)}" style="color:#f1f1f1">${esc(lines.stop)}</a>.<br>${esc(p.postal)}</p>
</td></tr></table></body></html>`;

  return { subject, text, html };
}

/** A plain address check: one @, a dot in the domain, no spaces, at most 254 characters. */
export function readEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const e = raw.trim().toLowerCase();
  return e.length <= 254 && /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/.test(e) ? e : null;
}
