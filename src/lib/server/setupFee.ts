import "server-only";
import { CELO } from "@altananetwork/sdk";
import { cookies } from "next/headers";
import { encodeFunctionData, erc20Abi, isAddress, isHash, type Address, type Hex } from "viem";
import { celoShort, feeUnitsFor, paidIn } from "../budget/fee";
import { agentAccount, sendTagged } from "../chain/agent";
import { CELO_TOKEN, UNISWAP_ROUTER, USDT } from "../chain/constants";
import { publicClient } from "../chain/read";
import { db } from "../db/client";
import { quoteSwap } from "../gifts/quote";
import { withAgentWallet } from "./agentLock";
import { HttpError } from "./auth";
import { caller, limit } from "./guard";
import { event } from "./gifts";

const registry = CELO as unknown as { keyStore: Address; keyStoreController: Address };
const feeAbi = [
  { type: "function", name: "getRegistrationFeeInWei", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "registrationFeeUSD", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
] as const;
const keysAbi = [{ type: "function", name: "getKeys", stateMutability: "view", inputs: [{ name: "user", type: "address" }], outputs: [{ type: "bytes32[]" }] }] as const;
const routerAbi = [
  {
    type: "function",
    name: "exactInputSingle",
    stateMutability: "payable",
    inputs: [
      {
        name: "p",
        type: "tuple",
        components: [
          { name: "tokenIn", type: "address" },
          { name: "tokenOut", type: "address" },
          { name: "fee", type: "uint24" },
          { name: "recipient", type: "address" },
          { name: "amountIn", type: "uint256" },
          { name: "amountOutMinimum", type: "uint256" },
          { name: "sqrtPriceLimitX96", type: "uint160" },
        ],
      },
    ],
    outputs: [{ name: "amountOut", type: "uint256" }],
  },
] as const;

/** Smallest balance a new budget may start with, on top of the setup fee: $1 for gifts. */
const MIN_BUDGET_UNITS = 1_000_000n;

async function openSetup() {
  const id = (await cookies()).get("minnly_setup")?.value;
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(400, "no_setup");
  const [row] = await db()`select id from setups where id = ${id} and used_at is null and created_at > now() - interval '1 hour'`;
  if (!row) throw new HttpError(400, "no_setup");
  return id;
}

/** Buys CELO for the agent wallet with USDT on Uniswap when it holds less than `want`. Runs under the agent lock. */
async function ensureAgentCelo(want: bigint) {
  const pub = publicClient();
  const me = agentAccount().address;
  const held = await pub.getBalance({ address: me });
  if (held >= want) return;
  const deficit = want - held;
  const probe = await quoteSwap(pub, "CELO", 1_000_000n);
  if (!probe || probe.amountOut === 0n) throw new HttpError(503, "no_celo_price");
  const amountIn = (deficit * 1_000_000n * 104n) / (probe.amountOut * 100n) + 1n;
  const q = await quoteSwap(pub, "CELO", amountIn);
  if (!q || q.amountOut < deficit) throw new HttpError(503, "no_celo_price");
  await sendTagged({ to: USDT, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [UNISWAP_ROUTER, amountIn] }), purpose: "setup-fee-approve" });
  await sendTagged({
    to: UNISWAP_ROUTER,
    data: encodeFunctionData({
      abi: routerAbi,
      functionName: "exactInputSingle",
      args: [{ tokenIn: USDT, tokenOut: CELO_TOKEN, fee: q.fee, recipient: me, amountIn, amountOutMinimum: deficit, sqrtPriceLimitX96: 0n }],
    }),
    purpose: "setup-fee-swap",
  });
}

/**
 * Sends a budget wallet the CELO for Altana's key registration: two keys on a new wallet, one when a
 * wallet sets up again. The giver pays it back in USDT right after the grant; the budget is not saved
 * until they do. The wallet must already hold the fee plus $1, and fronts are capped per caller and per day.
 */
export async function frontSetupFee(wallet: unknown) {
  const setupId = await openSetup();
  if (typeof wallet !== "string" || !isAddress(wallet)) throw new HttpError(400, "bad_wallet");
  const w = wallet.toLowerCase() as Address;

  // An unpaid fee belongs to a setup still in progress: hand back the same one. A paid fee means this
  // wallet is setting up again, so the new key's registration is worked out afresh below.
  const [prior] = await db()`select fee_units, front_tx, paid_tx from setup_fees where wallet = ${w}`;
  if (prior && !prior.paid_tx) return { feeUnits: String(prior.fee_units), agent: agentAccount().address, frontTx: prior.front_tx as string | null };

  const pub = publicClient();
  const [keys, feeWei, feeUsd18, celoHeld, usdtHeld, nonce, code] = await Promise.all([
    pub.readContract({ address: registry.keyStore, abi: keysAbi, functionName: "getKeys", args: [w] }),
    pub.readContract({ address: registry.keyStoreController, abi: feeAbi, functionName: "getRegistrationFeeInWei" }),
    pub.readContract({ address: registry.keyStoreController, abi: feeAbi, functionName: "registrationFeeUSD" }),
    pub.getBalance({ address: w }),
    pub.readContract({ address: USDT, abi: erc20Abi, functionName: "balanceOf", args: [w] }),
    pub.getTransactionCount({ address: w }),
    pub.getCode({ address: w }),
  ]);
  // The passkey is registered on the wallet's first transaction; Minnly's key on the grant.
  const toRegister = keys.length === 0 ? 2 : 1;
  const short = celoShort(feeWei, toRegister, celoHeld);
  if (short === 0n) return { feeUnits: "0", agent: agentAccount().address, frontTx: null };
  if (toRegister === 2 && (nonce > 0 || (code && code !== "0x"))) throw new HttpError(400, "not_a_new_wallet");
  const feeUnits = feeUnitsFor(toRegister, feeUsd18);
  if (usdtHeld < feeUnits + MIN_BUDGET_UNITS) throw new HttpError(400, "fund_first");

  await limit(`setup-fee:${await caller()}`, 3, 86400);
  await limit("setup-fee:all", Number(process.env.SETUP_FRONTS_PER_DAY ?? 5), 86400);
  const claimed = prior
    ? await db()`
        update setup_fees set setup_id = ${setupId}, fee_units = ${feeUnits.toString()}, front_wei = ${short.toString()}, front_tx = null, paid_tx = null, paid_at = null, created_at = now()
        where wallet = ${w} and paid_tx = ${prior.paid_tx} returning wallet`
    : await db()`
        insert into setup_fees (wallet, setup_id, fee_units, front_wei) values (${w}, ${setupId}, ${feeUnits.toString()}, ${short.toString()})
        on conflict (wallet) do nothing returning wallet`;
  if (!claimed.length) throw new HttpError(409, "fee_in_progress");

  try {
    const frontTx = await withAgentWallet(async () => {
      await ensureAgentCelo(short);
      const r = await sendTagged({ to: CELO_TOKEN, data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [w, short] }), purpose: "setup-fee-front" });
      return r.hash;
    });
    await db()`update setup_fees set front_tx = ${frontTx} where wallet = ${w}`;
    await event(null, "setup_fee_fronted", { wallet: w, wei: short.toString(), feeUnits: feeUnits.toString(), tx: frontTx });
    return { feeUnits: feeUnits.toString(), agent: agentAccount().address, frontTx };
  } catch (e) {
    await db()`delete from setup_fees where wallet = ${w} and front_tx is null`;
    throw e instanceof HttpError ? e : new HttpError(503, "fee_front_failed");
  }
}

/**
 * Before a budget is saved: a wallet Minnly sent registration CELO to must have paid the setup fee
 * back. `feeTx` is checked onchain for a USDT transfer from the wallet to Minnly of at least the fee.
 */
export async function settleSetupFee(wallet: Address, feeTx: unknown) {
  const w = wallet.toLowerCase() as Address;
  const [row] = await db()`select fee_units, paid_tx from setup_fees where wallet = ${w}`;
  if (!row || row.paid_tx) return;
  if (typeof feeTx !== "string" || !isHash(feeTx)) throw new HttpError(402, "setup_fee_unpaid");
  const pub = publicClient();
  let receipt;
  for (let i = 0; !receipt && i < 5; i++) {
    receipt = await pub.getTransactionReceipt({ hash: feeTx as Hex }).catch(() => undefined);
    if (!receipt) await new Promise((r) => setTimeout(r, 1500));
  }
  if (!receipt || receipt.status !== "success" || !paidIn(receipt.logs, USDT, w, agentAccount().address, BigInt(row.fee_units))) {
    throw new HttpError(402, "setup_fee_unpaid");
  }
  const paid = await db()`update setup_fees set paid_tx = ${feeTx.toLowerCase()}, paid_at = now() where wallet = ${w} and paid_tx is null returning wallet`.catch(() => []);
  if (!paid.length) throw new HttpError(402, "setup_fee_unpaid");
  await event(null, "setup_fee_paid", { wallet: w, tx: feeTx });
}
