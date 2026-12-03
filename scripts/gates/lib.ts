import { appendFileSync } from "node:fs";
import { erc20Abi, formatUnits, type Address } from "viem";
import { publicClient } from "@/lib/chain/read";
import { USDT, USDC, CELO_TOKEN, XAUT0 } from "@/lib/chain/constants";

export const pub = publicClient();
export const explorer = (h: string) => `https://celoscan.io/tx/${h}`;

/** Appends a gate result to the workbench log so every mainnet check leaves a record. */
export function record(gate: string, line: string) {
  const s = `- ${new Date().toISOString()} ${gate}: ${line}\n`;
  process.stdout.write(s);
  try {
    appendFileSync("workbench/gates.md", s);
  } catch {}
}

export async function balances(who: Address) {
  const out: Record<string, string> = {};
  for (const [name, t, d] of [["USDT", USDT, 6], ["USDC", USDC, 6], ["CELO", CELO_TOKEN, 18], ["XAUT0", XAUT0, 6]] as const) {
    out[name] = formatUnits(await pub.readContract({ address: t, abi: erc20Abi, functionName: "balanceOf", args: [who] }), d);
  }
  return out;
}

export function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}
