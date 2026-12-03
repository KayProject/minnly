import { origin } from "@/lib/server/gifts";

// ERC-8004 registration file for the Minnly agent.
export function GET() {
  const base = origin();
  return Response.json({
    type: "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
    name: "Minnly",
    description: "A gifting agent on Celo. A giver sets a budget once; the agent sends each gift on its day; the person receiving it chooses local currency, gold, dollars or crypto.",
    image: `${base}/icon.svg`,
    services: [{ name: "web", endpoint: base }, { name: "agent", endpoint: `${base}/agent` }],
    x402Support: false,
    active: true,
    supportedTrust: ["reputation"],
  });
}
