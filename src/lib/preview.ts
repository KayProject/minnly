/**
 * Preview mode, for the dev server only: the parts that need the gift contract or a funded wallet
 * answer with sample data, so every screen can be walked through before anything is onchain.
 * Off in production builds whatever the setting says.
 */
export const PREVIEW = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_PREVIEW === "1";

const CONTRACT = "0x0000000000000000000000000000000000000001";
const DEMO_LINK = "/g/0x" + "aa".repeat(32) + "#59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";
const day = 864e5;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();

type Gift = { id: string; person: string; amount_units: string; message: string | null; status: string; due_at: string; failure: null; route: string | null; token: string | null; delivery?: Record<string, string>; created_at?: string; times?: Record<string, string> };
const state = {
  people: [{ id: "p1", name: "Tolu", from_name: "Mum" as string | null, email: "tolu@example.com" as string | null, whatsapp: "2348012345678" as string | null }, { id: "p2", name: "Chidi", from_name: "Aunty Ngozi" as string | null, email: null as string | null, whatsapp: null as string | null }, { id: "p3", name: "Ada", from_name: null as string | null, email: null as string | null, whatsapp: null as string | null }],
  occasions: [{ id: "o1", kind: "birthday", month: 3, day: 14, amount_units: "20000000", message: "Happy birthday, Tolu.", person: "Tolu" }],
  gifts: [
    { id: "a", person: "Tolu", amount_units: "20000000", message: "Happy birthday, Tolu.", status: "waiting", due_at: iso(0), failure: null, route: null, token: null, delivery: { email: "sent", whatsapp: "sent" }, created_at: iso(-20 * day), times: { sent: iso(-2 * 3600e3), emailed: iso(-2 * 3600e3 + 9e3), whatsapped: iso(-2 * 3600e3 + 12e3) } },
    { id: "b", person: "Chidi", amount_units: "15000000", message: null, status: "scheduled", due_at: iso(3 * day), failure: null, route: null, token: null },
    { id: "c", person: "Ada", amount_units: "10000000", message: null, status: "claimed", due_at: iso(-9 * day), failure: null, route: "gold", token: "XAUT0", delivery: { email: "sent" }, created_at: iso(-30 * day), times: { sent: iso(-9 * day), emailed: iso(-9 * day + 6e3), claimed: iso(-8 * day) } },
  ] as Gift[],
  spent: 30_000_000,
  revoked: null as string | null,
  paused: null as string | null,
  signedOut: false,
  empty: false,
};

const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const units = (usd: string) => String(Math.round(Number(usd) * 1e6));

/** "Send Chidi $15 on Saturday for his new job" into a draft, roughly the way the real reader does. */
function parse(text: string) {
  const amount = text.match(/\$?\s*(\d+(?:\.\d{1,2})?)/)?.[1] ?? null;
  const person = text.match(/(?:[Ss]end|[Gg]ive|to)\s+([A-Z][a-z]+)/)?.[1] ?? null;
  const message = text.match(/["“](.+?)["”]/)?.[1] ?? null;
  return { person, amount, date: iso(3 * day).slice(0, 10), message, occasion: /birthday/i.test(text) ? "birthday" : "occasion", repeat: /every year|yearly/i.test(text) ? "yearly" : "once" };
}

async function answer(path: string, method: string, body: string | null): Promise<Response | null> {
  const data = body ? JSON.parse(body) : {};
  if (path === "/api/contract") return ok({ ready: true, giftsContract: CONTRACT, chainId: 42220 });
  if (path === "/api/budget/key") return ok({ address: CONTRACT, publicKey: "0x04", giftsContract: CONTRACT });
  if (path === "/api/budget/setup-fee") return await wait(900), ok({ feeUnits: "1000000", agent: CONTRACT, frontTx: null });
  if (path === "/api/budget" && method === "POST") return remember(true), (state.signedOut = false), (state.revoked = null), ok({ ok: true });
  if (path === "/api/budget/revoked") return (state.revoked = iso(0)), ok({ ok: true });
  if (path === "/api/budget/pause") return (state.paused = body && JSON.parse(body).paused ? iso(0) : null), ok({ ok: true });
  if (path === "/api/me" && state.signedOut) return ok({ error: "signed_out" }, 401);
  if (path === "/api/me")
    return ok({
      giver: { name: "", wallet: "0x" + "22".repeat(20), balanceUnits: "140000000" },
      budget: { capUnits: "50000000", spentUnits: String(state.spent), expiresAt: iso(18250 * day), revokedAt: state.revoked, pausedAt: state.paused, session: {} },
      people: state.people,
      occasions: state.occasions,
      gifts: state.gifts,
      week: { sent: state.gifts.filter((g) => g.status !== "scheduled").length, claimed: state.gifts.filter((g) => g.status === "claimed").length, passed: 0, returned: 0 },
    });
  if (path === "/api/parse") return await wait(700), ok(parse(String(data.text ?? "")));
  if (path === "/api/voice") {
    await wait(1200);
    const heard = 'Send Chidi $15 on Saturday for his new job "Congratulations on the new job"';
    return ok({ heard, parsed: parse(heard) });
  }
  if (path === "/api/auth/signout") return remember(false), (state.signedOut = true), ok({ ok: true });
  if (path === "/api/auth/challenge") return ok({ challenge: "preview" });
  if (path === "/api/auth/passkey") return await wait(600), remember(true), (state.signedOut = false), ok({ ok: true });
  if (path === "/api/people" && method === "POST") {
    const p = { id: "p" + (state.people.length + 1), name: String(data.name), from_name: data.fromName ? String(data.fromName) : null, email: null as string | null, whatsapp: null as string | null };
    state.people.push(p);
    return ok(p);
  }
  const person = path.match(/^\/api\/people\/(.+)$/);
  if (person && method === "PATCH") {
    const p = state.people.find((x) => x.id === person[1]);
    if (!p) return ok({ error: "no_person" }, 404);
    const email = data.email ? String(data.email).trim() : null;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return ok({ error: "bad_email" }, 400);
    let wa = data.whatsapp ? String(data.whatsapp).trim().replace(/[\s().-]/g, "") : null;
    if (wa) wa = wa.startsWith("+") ? wa.slice(1) : wa.startsWith("00") ? wa.slice(2) : /^0\d{10}$/.test(wa) ? "234" + wa.slice(1) : wa;
    if (wa && !/^[1-9]\d{7,14}$/.test(wa)) return ok({ error: "bad_whatsapp" }, 400);
    p.email = email;
    p.whatsapp = wa;
    return ok(p);
  }
  if (path === "/api/occasions" && method === "POST") {
    const person = state.people.find((p) => p.id === data.personId)?.name ?? "";
    const d = new Date(data.date);
    state.occasions.push({ id: "o" + Date.now(), kind: data.kind, month: d.getMonth() + 1, day: d.getDate(), amount_units: units(data.amount), message: data.message ?? null, person });
    return ok({ ok: true });
  }
  const occ = path.match(/^\/api\/occasions\/(.+)$/);
  if (occ && method === "DELETE") return (state.occasions = state.occasions.filter((o) => o.id !== occ[1])), ok({ ok: true });
  if (path === "/api/gifts" && method === "POST") {
    const who = state.people.find((p) => p.id === data.personId);
    if (who && data.fromName) who.from_name = String(data.fromName);
    if (who && data.email !== undefined) who.email = data.email ? String(data.email) : null;
    if (who && data.whatsapp !== undefined) who.whatsapp = data.whatsapp ? String(data.whatsapp) : null;
    const person = who?.name ?? "";
    const g: Gift = { id: "g" + Date.now(), person, amount_units: units(data.amount), message: data.message ?? null, status: "scheduled", due_at: new Date(data.dueDate).toISOString(), failure: null, route: null, token: null };
    state.gifts.unshift(g);
    return ok({ id: g.id, due_at: g.due_at });
  }
  const send = path.match(/^\/api\/gifts\/(.+)\/send$/);
  if (send) {
    await wait(900);
    const g = state.gifts.find((x) => x.id === send[1]);
    if (g) { g.status = "waiting"; g.due_at = iso(0); state.spent += Number(g.amount_units); }
    const emailed = Boolean(state.people.find((p) => p.name === g?.person)?.email);
    return ok({ status: "waiting", link: location.origin + DEMO_LINK, emailed });
  }
  if (/^\/api\/gifts\/.+\/link$/.test(path)) return ok({ link: location.origin + DEMO_LINK });
  if (/^\/api\/claim\/0x[a-f0-9]+$/.test(path) && method === "POST") return await wait(1200), ok({ txs: ["0x" + "ab".repeat(32)] });
  if (/^\/api\/claim\/0x[a-f0-9]+\/pass$/.test(path)) return await wait(800), ok({ ok: true });
  if (/^\/api\/claim\/0x[a-f0-9]+\/bank$/.test(path)) return await wait(500), ok(PREVIEW_BANK);
  if (/^\/api\/claim\/0x[a-f0-9]+\/bank\/retry$/.test(path)) return await wait(1200), ok({ payout: { stage: "sending", bank: "Access Bank", last4: "6789", naira: 29000 } });
  return null;
}

const PREVIEW_BANK = {
  enabled: true,
  ok: true,
  naira: 29000,
  rate: 1450,
  banks: ["Access Bank", "First Bank of Nigeria", "Guaranty Trust Bank", "Kuda Microfinance Bank", "Moniepoint Microfinance Bank", "OPay", "PalmPay", "United Bank for Africa", "Zenith Bank"].map((label, i) => ({ value: String(100 + i), label })),
  to: "0x00000000000000000000000000000000000000a1",
  terms: { route: 2, localAmount: "20000000" },
  needsEmail: false,
  needsPhone: true,
};

/** Preview sign-in lasts for the browser tab, like a session cookie, so /app stays shut until Sign in is pressed. */
const SIGNED_IN = "minnly-preview-signed-in";
function remember(on: boolean) {
  if (on) sessionStorage.setItem(SIGNED_IN, "1");
  else sessionStorage.removeItem(SIGNED_IN);
}

/** Wraps fetch once, in the browser, when preview is on. A USDT balance read answers $5. */
export function installPreview() {
  if (!PREVIEW || typeof window === "undefined") return;
  const w = window as Window & { __minnlyPreview?: boolean };
  if (w.__minnlyPreview) return;
  w.__minnlyPreview = true;
  const q = new URLSearchParams(location.search);
  // Screen jumps (?at=) from the dev-only screens index open straight in; everything else needs Sign in first.
  state.signedOut = q.has("signedout") || (!q.has("at") && sessionStorage.getItem(SIGNED_IN) !== "1");
  state.empty = q.has("empty");
  const real = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const body = typeof init?.body === "string" ? init.body : null;
    if (url.origin === location.origin) {
      const r = await answer(url.pathname, method, body);
      if (r) return r;
    }
    if (url.hostname.includes("forno") && body?.includes("0x70a08231")) {
      const q = JSON.parse(body);
      const one = (x: { id: number }) => ({ jsonrpc: "2.0", id: x.id, result: "0x" + (state.empty ? 0 : 5_000_000).toString(16).padStart(64, "0") });
      return ok(Array.isArray(q) ? q.map(one) : one(q));
    }
    return real(input, init);
  };
}

/** A stand-in for the passkey wallet: same shape the setup flow reads. */
export async function previewWallet() {
  await wait(900);
  return { address: "0x" + "22".repeat(20), signer: null } as unknown;
}

/** Preview only: `?at=<screen>` opens a flow on that screen, so every screen has its own link. */
export function previewAt(): string | null {
  if (!PREVIEW || typeof window === "undefined") return null;
  return new URLSearchParams(location.search).get("at");
}
