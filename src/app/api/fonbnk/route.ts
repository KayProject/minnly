import { applyStatus } from "@/lib/server/bankPayout";
import { fonbnkConfig, webhookValid } from "@/lib/server/fonbnk";

// Fonbnk order updates. Signed with the webhook secret; anything else is refused.
export async function POST(req: Request) {
  const cfg = fonbnkConfig();
  if (!cfg?.webhookSecret) return new Response(null, { status: 404 });
  const raw = await req.text();
  if (!webhookValid(raw, req.headers.get("x-signature"), cfg.webhookSecret)) return new Response(null, { status: 401 });
  let order: { _id?: unknown; status?: unknown } | undefined;
  try {
    const j = JSON.parse(raw);
    if (j?.event !== "order-status-change") return new Response(null, { status: 204 });
    order = j?.data?.order;
  } catch {
    return new Response(null, { status: 400 });
  }
  if (typeof order?._id !== "string" || typeof order.status !== "string") return new Response(null, { status: 204 });
  try {
    await applyStatus(order._id, order.status);
  } catch {
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 204 });
}
