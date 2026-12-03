/** A giver's request read into fields. Nothing here moves money; the giver confirms every field. */
export type Parsed = {
  person: string | null;
  amount: string | null;
  date: string | null; // YYYY-MM-DD
  message: string | null;
  occasion: string | null;
  repeat: "once" | "yearly";
  unknown: string[];
};

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const OCCASIONS = ["birthday", "wedding", "anniversary", "graduation", "christmas", "eid", "new year", "naming", "valentine", "mother's day", "father's day"];

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The next date on or after `today` for a month and day. */
function nextDate(today: Date, month: number, day: number): string {
  const y = today.getUTCFullYear();
  const d = new Date(Date.UTC(y, month, day));
  if (d < new Date(Date.UTC(y, today.getUTCMonth(), today.getUTCDate()))) d.setUTCFullYear(y + 1);
  return iso(d);
}

/** Rule-based reading. Used on its own when no model is configured, and to check the model's dates. */
export function parseRules(text: string, today = new Date()): Parsed {
  const t = text.trim();
  const lower = t.toLowerCase();
  const out: Parsed = { person: null, amount: null, date: null, message: null, occasion: null, repeat: "once", unknown: [] };

  const amt = lower.match(/(?:\$|usd\s?|usdt\s?)(\d+(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?)\s?(?:dollars?|usd|usdt)\b/);
  if (amt) out.amount = amt[1] ?? amt[2];

  const quoted = t.match(/["“](.+?)["”]/);
  if (quoted) out.message = quoted[1].slice(0, 280);

  out.occasion = OCCASIONS.find((o) => lower.includes(o)) ?? null;
  if (/\b(every year|each year|yearly|annually)\b/.test(lower) || /\bbirthday\b/.test(lower) && !/\bthis\b|\bon (mon|tue|wed|thu|fri|sat|sun)/.test(lower)) {
    out.repeat = out.occasion === "birthday" && /\bevery\b|\beach\b|yearly|annually/.test(lower) ? "yearly" : out.repeat;
  }

  const who = t.match(/\b(?:send|give|gift|to)\s+(?!me\b|my\b|her\b|him\b|them\b)([A-Z][\p{L}'-]+(?:\s[A-Z][\p{L}'-]+)?)/u) ?? t.match(/\b(?:my\s)?(mum|mom|dad|mother|father|sister|brother|aunt|uncle|grandma|grandpa)\b/i);
  if (who) out.person = who[1].replace(/'s$/, "");

  if (/\btoday\b|\bnow\b/.test(lower)) out.date = iso(today);
  else if (/\btomorrow\b/.test(lower)) out.date = iso(new Date(today.getTime() + 86400000));
  else if (lower.includes("christmas")) out.date = nextDate(today, 11, 25);
  else {
    const md = lower.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS.join("|")})\\b|\\b(${MONTHS.join("|")})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`));
    if (md) {
      const month = MONTHS.indexOf(md[2] ?? md[3]);
      const day = Number(md[1] ?? md[4]);
      out.date = nextDate(today, month, day);
    } else {
      const dow = lower.match(new RegExp(`\\b(?:on\\s|this\\s|next\\s)?(${DAYS.join("|")})\\b`));
      if (dow) {
        const target = DAYS.indexOf(dow[1]);
        const diff = (target - today.getUTCDay() + 7) % 7 || 7;
        out.date = iso(new Date(today.getTime() + diff * 86400000));
      }
    }
  }

  for (const k of ["person", "amount", "date"] as const) if (!out[k]) out.unknown.push(k);
  return out;
}

/**
 * Reads the request with a small language model when a key is configured, then keeps only fields
 * that pass the same checks as the rules. The model never signs or sends anything.
 */
export async function parseRequest(text: string, today = new Date()): Promise<Parsed> {
  const rules = parseRules(text, today);
  const key = process.env.GROQ_API_KEY;
  if (!key) return rules;
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-oss-20b",
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `Today is ${iso(today)}. Read a gift request into JSON with keys person (name or relation, string|null), amount (US dollars as a number string|null), date (YYYY-MM-DD, the next occurrence, |null), message (the words to send, |null), occasion (|null), repeat ("once"|"yearly"). Use null for anything not stated. Output JSON only.`,
          },
          { role: "user", content: text.slice(0, 500) },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return rules;
    const j = await res.json();
    const m = JSON.parse(j.choices?.[0]?.message?.content ?? "{}");
    const out: Parsed = {
      person: typeof m.person === "string" && m.person.trim() ? m.person.trim().slice(0, 60) : rules.person,
      amount: typeof m.amount === "string" || typeof m.amount === "number" ? (/^\d+(\.\d{1,2})?$/.test(String(m.amount)) ? String(m.amount) : rules.amount) : rules.amount,
      date: typeof m.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(m.date) && m.date >= iso(today) ? m.date : rules.date,
      message: typeof m.message === "string" && m.message.trim() ? m.message.trim().slice(0, 280) : rules.message,
      occasion: typeof m.occasion === "string" ? m.occasion.slice(0, 40) : rules.occasion,
      repeat: m.repeat === "yearly" ? "yearly" : "once",
      unknown: [],
    };
    for (const k of ["person", "amount", "date"] as const) if (!out[k]) out.unknown.push(k);
    return out;
  } catch {
    return rules;
  }
}
