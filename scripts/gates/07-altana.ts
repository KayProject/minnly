import { CELO, getKeys, keyHashForSessionOrKey, serializeSession, signerFromPrivateKey, type Session } from "@altananetwork/sdk";
import { encodeFunctionData, erc20Abi, formatUnits, type Address } from "viem";
import { agentAccount, sendTagged } from "@/lib/chain/agent";
import { USDT } from "@/lib/chain/constants";
import { celoShort } from "@/lib/budget/fee";
import { altana, budgetPermissions, sendFromBudget } from "@/lib/budget/altana";
import { sessionKeyFor } from "@/lib/budget/keys";
import { newClaimKey } from "@/lib/gifts/claimKey";
import { balances, explorer, need, pub, record } from "./lib";

const feeAbi = [{ type: "function", name: "getRegistrationFeeInWei", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] }] as const;
const spendAbi = [{ type: "function", name: "spendInfos", stateMutability: "view", inputs: [{ name: "keyHash", type: "bytes32" }], outputs: [{ name: "results", type: "tuple[]", components: [{ name: "token", type: "address" }, { name: "period", type: "uint8" }, { name: "limit", type: "uint256" }, { name: "spent", type: "uint256" }, { name: "lastUpdated", type: "uint256" }, { name: "currentSpent", type: "uint256" }, { name: "current", type: "uint256" }] }] }] as const;

// G2 + G3: a test budget wallet with a monthly cap of 1.5 gifts. Gift 1 must go through; gift 2
// must fail on the cap; after revoking, nothing moves. Reports the grant cost.
// GATE_GIFT_USDT sets the gift size (default 1); the wallet is funded with 2.6 gifts.
const gifts = need("GIFTS_CONTRACT") as Address;
need("SESSION_SIGNER_KEY");
const gift = BigInt(Math.round(Number(process.env.GATE_GIFT_USDT ?? "1") * 1e6));
const client = altana();
// The admin key is derived from SESSION_SIGNER_KEY and a logged run id, so a funded test wallet
// can always be reopened. GATE_RUN reuses an earlier run's wallet.
const run = process.env.GATE_RUN ?? String(Date.now());
const admin = signerFromPrivateKey(sessionKeyFor(`gate-07-admin:${run}`));
const wallet = await client.createWallet({ signer: admin });
record("G2 altana", `run ${run} budget wallet ${wallet.address}`);
// A first grant pays Altana's KeyStore registration in CELO, twice. Stop before funding if it is missing.
const fee = await pub.readContract({ address: (CELO as unknown as { keyStoreController: Address }).keyStoreController, abi: feeAbi, functionName: "getRegistrationFeeInWei" });
// An earlier run's budget wallet; never fund it again.
if (wallet.address.toLowerCase() === "0xc4b5de283d226763a4b5616a680078c02046ec27") throw new Error("refusing the retired 5 Dec budget wallet; set a new GATE_RUN");
const sessionSigner = signerFromPrivateKey(sessionKeyFor("gate-07"));
const permissions = budgetPermissions(gifts, (gift * 3n) / 2n);

// Resume: if an earlier run already granted this wallet's session, reopen it from the chain and go
// straight to the remaining checks. No fronting, funding or new grant (a new grant could reset the cap).
const keyHash = keyHashForSessionOrKey(sessionSigner.publicKey);
const onAccount = await getKeys(pub as never, wallet.address);
const at = onAccount.keyHashes.findIndex((h) => h.toLowerCase() === keyHash.toLowerCase());
const now = Math.floor(Date.now() / 1000);
if (at >= 0 && Number(onAccount.keys[at].expiry) > now + 3600) {
  const expiry = Number(onAccount.keys[at].expiry);
  const caps = await pub.readContract({ address: wallet.address, abi: spendAbi, functionName: "spendInfos", args: [keyHash] });
  const cap = caps.find((c) => c.token.toLowerCase() === USDT.toLowerCase());
  if (!cap || cap.limit !== (gift * 3n) / 2n) throw new Error(`live session cap is ${cap ? formatUnits(cap.limit, 6) : "missing"} USDT, not 1.5 x GATE_GIFT_USDT; set the gift size this run used`);
  const held = await balances(wallet.address);
  record("G2 altana", `resume: session ${keyHash} live until ${new Date(expiry * 1000).toISOString()}; cap ${formatUnits(cap.limit, 6)} USDT/month, spent ${formatUnits(cap.currentSpent, 6)}, left ${formatUnits(cap.limit - cap.currentSpent, 6)}; wallet holds ${held.USDT} USDT, ${held.CELO} CELO`);
  const session: Session = { walletAddress: wallet.address, signer: sessionSigner, publicKey: sessionSigner.publicKey, permissions, expiry };
  const revokeQuote = await client.quoteRevokeSession({ wallet, signer: admin, session } as Parameters<typeof client.quoteRevokeSession>[0]);
  record("G2 altana", `revoke will cost: ${revokeQuote.lines.map((l) => `${l.kind} leg ${formatUnits(l.fee ?? 0n, 6)} of ${l.feeToken} from ${l.payer}`).join("; ")}`);
  const giftOneDone = cap.currentSpent >= gift;
  record("G2 altana", `resume plan: ${giftOneDone ? "gift 1 already sent (see gates.md), skip it" : "gift 1"}, gift 2 over cap, revoke, gift after revoke`);
  // GATE_CHECK=1 stops here: prints the resumed state and spends nothing.
  if (process.env.GATE_CHECK === "1") process.exit(0);
  await checks(session, !giftOneDone);
  process.exit(0);
}

const celoHeld = await pub.getBalance({ address: wallet.address });
// Each of the two registrations carries 110% of the fee; Altana refunds the extra 10%.
// Keys already in Altana's KeyStore (a resumed run) need no fee again.
const registered = await pub.readContract({ address: (CELO as unknown as { keyStore: Address }).keyStore, abi: [{ type: "function", name: "getKeys", stateMutability: "view", inputs: [{ name: "user", type: "address" }], outputs: [{ type: "bytes32[]" }] }] as const, functionName: "getKeys", args: [wallet.address] });
const short = celoShort(fee, Math.max(0, 2 - registered.length), celoHeld);
const agentNow = await balances(agentAccount().address);
record("G2 altana", `${registered.length} keys registered, needs ${formatUnits(short, 18)} more CELO for registration (holds ${formatUnits(celoHeld, 18)}), ${formatUnits((gift * 26n) / 10n, 6)} USDT to fund; agent holds ${agentNow.CELO} CELO, ${agentNow.USDT} USDT`);
// GATE_CHECK=1 stops here: prints what the run needs and spends nothing.
if (process.env.GATE_CHECK === "1") process.exit(0);
// The agent fronts the registration CELO, as the live setup does for a new giver.
if (short > 0n) {
  const { hash: h } = await sendTagged({ to: wallet.address, data: "0x", value: short, purpose: "front-registration-celo" });
  record("G2 altana", `fronted ${formatUnits(short, 18)} CELO ${explorer(h)}`);
}

// Tops the wallet up to 2.6 gifts; a resumed run sends only what is missing.
const usdtHeld = await pub.readContract({ address: USDT, abi: erc20Abi, functionName: "balanceOf", args: [wallet.address] });
const topUp = (gift * 26n) / 10n > usdtHeld + (gift / 2n) ? (gift * 26n) / 10n - usdtHeld : 0n;
if (topUp > 0n) await sendTagged({ to: USDT, data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [wallet.address, topUp] }), purpose: "fund-test-budget" });
const before = await balances(wallet.address);

const session = await client.grantSession({
  wallet,
  signer: admin,
  sessionSigner,
  permissions,
  expiry: Math.floor(Date.now() / 1000) + 7 * 24 * 3600,
  feeToken: USDT,
} as Parameters<typeof client.grantSession>[0]);
const after = await balances(wallet.address);
record("G2 altana", `granted ${explorer(session.transactionHash ?? "")}; USDT ${before.USDT} -> ${after.USDT}, CELO ${before.CELO} -> ${after.CELO}`);
await checks(session, true);

// Gift 1 (unless an earlier run sent it), gift 2 over the cap, revoke, then a gift after revoking.
// A refused gift may come back FAILED or as a thrown relay error; both count as FAILED.
async function checks(session: Session, giftOne: boolean) {
  const stored = serializeSession(session);
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const send = async (amount: bigint) => {
    try {
      const r = await sendFromBudget(stored, "gate-07", gifts, { ...pick(), amount, expiresAt: exp });
      return `${r.status} code ${r.code} ${explorer(r.hash ?? "")}`;
    } catch (e) {
      return `FAILED (refused: ${String((e as Error).message ?? e).replace(/\s+/g, " ").slice(0, 240)})`;
    }
  };
  if (giftOne) record("G3 cap", `gift 1 ${await send(gift)} — PASS only if CONFIRMED`);
  record("G3 cap", `gift 2 (over cap) ${await send(gift)} — PASS only if FAILED`);

  const rev = await client.revokeSession({ wallet, signer: admin, session } as Parameters<typeof client.revokeSession>[0]);
  record("G2 altana", `revoked ${JSON.stringify(rev, (_, v) => (typeof v === "bigint" ? v.toString() : v)).slice(0, 400)}`);
  record("G2 altana", `after revoke ${await send(100_000n)} — PASS only if FAILED; wallet left ${(await balances(wallet.address)).USDT} USDT`);
}

function pick() {
  const k = newClaimKey();
  return { id: k.id, claimKey: k.address };
}
