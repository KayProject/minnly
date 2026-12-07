// Corridor check on a local fork of Celo: for each currency, create a gift, claim it as local
// currency through the split route, and convert with a real Textile quote. Nothing reaches mainnet:
// every chain request goes to the fork, a signed transaction bound anywhere else throws, paid reads
// are off, and Textile is never told about fork transactions. The agent key is the real one (the
// contract pays the local part to it, and Textile quotes only a taker holding the USDT on mainnet),
// so its nonce on the fork is moved a million ahead: nothing signed here is valid on mainnet.
//
//   anvil --fork-url https://forno.celo.org --port 8546
//   FORK_RPC=http://127.0.0.1:8546 pnpm gate scripts/gates/08-corridors-fork.ts
import { encodeAbiParameters, keccak256, toHex, type Address } from "viem";
import { english, generateMnemonic, mnemonicToAccount } from "viem/accounts";

const NONCE_GAP = 1_000_000;

const FORK = process.env.FORK_RPC ?? "http://127.0.0.1:8546";
const RPC_HOSTS = ["forno.celo.org", "gateway.usebuy.ai"];

async function rpc(method: string, params: unknown[] = []) {
  const res = await realFetch(FORK, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const out = await res.json();
  if (out.error) throw new Error(`${method}: ${out.error.message}`);
  return out.result;
}

const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  if (RPC_HOSTS.includes(url.hostname)) return realFetch(FORK, init);
  if (url.origin !== new URL(FORK).origin && typeof init?.body === "string" && init.body.includes("eth_sendRawTransaction")) throw new Error(`refused a transaction to ${url.host}`);
  // A fork transaction hash means nothing to Textile; never report one.
  if (url.hostname.includes("textile") && url.pathname.endsWith("/submit")) return new Response("{}", { status: 200 });
  return realFetch(input, init);
}) as typeof fetch;

if (!String(await rpc("web3_clientVersion")).startsWith("anvil") || Number(await rpc("eth_chainId")) !== 42220) {
  throw new Error(`${FORK} is not an anvil fork of Celo`);
}
Object.assign(process.env, { CELO_RPC_URL: FORK, BUY_READS: "0", AGENT_GAS_IN_CELO: "1" });

const { erc20Abi, encodeFunctionData, formatUnits } = await import("viem");
const { agentAccount, sendTagged } = await import("@/lib/chain/agent");
const { CHAIN_ID, CORRIDORS, USDT } = await import("@/lib/chain/constants");
const { giftsAbi } = await import("@/lib/gifts/abi");
const { newClaimKey, Route, signClaim } = await import("@/lib/gifts/claimKey");
const { quoteCurrency } = await import("@/lib/gifts/quote");
const { convertAndDeliver } = await import("@/lib/gifts/settle");
const { publicClient } = await import("@/lib/chain/read");
const { need, record } = await import("./lib");
type Corridor = keyof typeof CORRIDORS;

const gifts = need("GIFTS_CONTRACT") as Address;
const agent = agentAccount().address;
const mainnetNonce = Number(await rpc("eth_getTransactionCount", [agent, "latest"]));
await rpc("anvil_setNonce", [agent, toHex(mainnetNonce + NONCE_GAP)]);
if (Number(await rpc("eth_getTransactionCount", [agent, "latest"])) < mainnetNonce + NONCE_GAP) throw new Error("nonce gap not set");
const pub = publicClient();
const amount = BigInt(process.env.GATE_GIFT_UNITS ?? 1_200_000);
// Rough local units per US dollar in Dec 2026, to catch a decimals mistake (off by 10^n), not to judge price.
const RATE: Record<Corridor, [number, number]> = {
  cNGN: [800, 3000], IDRX: [10000, 25000], wBRL: [3, 10], wARS: [500, 5000], wCOP: [2000, 7000], wMXN: [10, 30],
};

// USDT keeps balances at storage slot 51; give the fork agent gas and enough USDT for every corridor.
const corridors = (process.env.CORRIDORS?.split(",") ?? Object.keys(CORRIDORS)) as Corridor[];
await rpc("anvil_setBalance", [agent, toHex(10n ** 20n)]);
const slot = keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [agent, 51n]));
await rpc("anvil_setStorageAt", [USDT, slot, toHex(amount * BigInt(corridors.length + 1), { size: 32 })]);
const funded = await pub.readContract({ address: USDT, abi: erc20Abi, functionName: "balanceOf", args: [agent] });
if (funded < amount * BigInt(corridors.length)) throw new Error("USDT funding on the fork failed");
record("G8 corridors (fork)", `fork at block ${BigInt(await rpc("eth_blockNumber"))}, agent ${agent}, gift ${formatUnits(amount, 6)} USDT each`);

const results: string[] = [];
for (const c of corridors) {
  const tag = `G8 ${c} (fork)`;
  const to = mnemonicToAccount(generateMnemonic(english)).address;
  try {
    const q = await quoteCurrency(c, amount);
    record(tag, `preview: local ${formatUnits(q.localUnits, 6)} USDT -> ${formatUnits(q.localOut, CORRIDORS[c].decimals)} ${c}, dollars ${formatUnits(q.dollarUnits, 6)}`);
    const k = newClaimKey();
    await sendTagged({ to: USDT, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [gifts, amount] }), purpose: "fork-approve" });
    await sendTagged({ to: gifts, data: encodeFunctionData({ abi: giftsAbi, functionName: "create", args: [k.id, k.address, amount, Math.floor(Date.now() / 1000) + 3600] }), purpose: "fork-create" });
    // With no depth the app claims the whole gift as dollars, as here.
    if (q.localUnits === 0n) {
      const sig = await signClaim(k.privateKey, gifts, CHAIN_ID, { id: k.id, route: Route.Direct, to });
      await sendTagged({ to: gifts, data: encodeFunctionData({ abi: giftsAbi, functionName: "claimDirect", args: [k.id, to, sig] }), purpose: "fork-claim-direct" });
    } else {
      const sig = await signClaim(k.privateKey, gifts, CHAIN_ID, { id: k.id, route: Route.Split, to, localAmount: q.localUnits });
      await sendTagged({ to: gifts, data: encodeFunctionData({ abi: giftsAbi, functionName: "claimSplit", args: [k.id, to, q.localUnits, sig] }), purpose: "fork-claim-split" });
    }
    const usdtTo = await pub.readContract({ address: USDT, abi: erc20Abi, functionName: "balanceOf", args: [to] });
    if (usdtTo !== q.dollarUnits) throw new Error(`recipient got ${usdtTo} USDT units, expected ${q.dollarUnits}`);
    if (q.localUnits === 0n) {
      results.push(`${c}: no Textile depth, whole gift paid as ${formatUnits(usdtTo, 6)} USDT`);
      record(tag, results.at(-1)!);
      continue;
    }
    const out = await convertAndDeliver(c, q.localUnits, to, () => {});
    const got = await pub.readContract({ address: out.token, abi: erc20Abi, functionName: "balanceOf", args: [to] });
    if (out.fellBack) {
      results.push(`${c}: no firm quote (${out.fellBack}), paid ${formatUnits(got, 6)} USDT instead`);
    } else {
      if (got !== out.amount) throw new Error(`recipient holds ${got}, delivered ${out.amount}`);
      const local = Number(formatUnits(got, CORRIDORS[c].decimals));
      const rate = local / Number(formatUnits(q.localUnits, 6));
      const [lo, hi] = RATE[c];
      const vsPreview = q.localOut ? Number(got - q.localOut) / Number(q.localOut) : 0;
      const ok = rate >= lo && rate <= hi;
      results.push(`${c}: ${ok ? "PASS" : "FAIL"} received ${local} ${c} (${rate.toFixed(2)} per USDT, ${(vsPreview * 100).toFixed(2)}% vs preview) + ${formatUnits(usdtTo, 6)} USDT`);
      if (!ok) process.exitCode = 1;
    }
    record(tag, results.at(-1)!);
  } catch (e) {
    results.push(`${c}: ERROR ${String((e as Error).message ?? e).slice(0, 200)}`);
    record(tag, results.at(-1)!);
    process.exitCode = 1;
  }
}
console.log("\n" + results.join("\n"));
