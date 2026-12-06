import { CELO, serializeSession, signerFromPrivateKey } from "@altananetwork/sdk";
import { encodeFunctionData, erc20Abi, formatUnits, type Address } from "viem";
import { agentAccount, sendTagged } from "@/lib/chain/agent";
import { USDT } from "@/lib/chain/constants";
import { altana, budgetPermissions, sendFromBudget } from "@/lib/budget/altana";
import { sessionKeyFor } from "@/lib/budget/keys";
import { newClaimKey } from "@/lib/gifts/claimKey";
import { balances, explorer, need, pub, record } from "./lib";

const feeAbi = [{ type: "function", name: "getRegistrationFeeInWei", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] }] as const;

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
const celoHeld = await pub.getBalance({ address: wallet.address });
const celoShort = celoHeld < fee * 2n ? fee * 2n - celoHeld + fee / 50n : 0n;
const agentNow = await balances(agentAccount().address);
record("G2 altana", `needs ${formatUnits(fee * 2n, 18)} CELO for registration (holds ${formatUnits(celoHeld, 18)}), ${formatUnits((gift * 26n) / 10n, 6)} USDT to fund; agent holds ${agentNow.CELO} CELO, ${agentNow.USDT} USDT`);
// GATE_CHECK=1 stops here: prints what the run needs and spends nothing.
if (process.env.GATE_CHECK === "1") process.exit(0);
// The agent fronts the registration CELO, as the live setup does for a new giver.
if (celoShort > 0n) {
  const { hash: h } = await sendTagged({ to: wallet.address, data: "0x", value: celoShort, purpose: "front-registration-celo" });
  record("G2 altana", `fronted ${formatUnits(celoShort, 18)} CELO ${explorer(h)}`);
}

await sendTagged({ to: USDT, data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [wallet.address, (gift * 26n) / 10n] }), purpose: "fund-test-budget" });
const before = await balances(wallet.address);

const sessionSigner = signerFromPrivateKey(sessionKeyFor("gate-07"));
const session = await client.grantSession({
  wallet,
  signer: admin,
  sessionSigner,
  permissions: budgetPermissions(gifts, (gift * 3n) / 2n),
  expiry: Math.floor(Date.now() / 1000) + 7 * 24 * 3600,
  feeToken: USDT,
} as Parameters<typeof client.grantSession>[0]);
const after = await balances(wallet.address);
record("G2 altana", `granted ${explorer(session.transactionHash ?? "")}; USDT ${before.USDT} -> ${after.USDT}, CELO ${before.CELO} -> ${after.CELO}`);

const stored = serializeSession(session);
const exp = Math.floor(Date.now() / 1000) + 3600;
const g1 = await sendFromBudget(stored, "gate-07", gifts, { ...pick(), amount: gift, expiresAt: exp });
record("G3 cap", `gift 1 ${g1.status} ${explorer(g1.hash ?? "")}`);
const g2 = await sendFromBudget(stored, "gate-07", gifts, { ...pick(), amount: gift, expiresAt: exp });
record("G3 cap", `gift 2 (over cap) ${g2.status} code ${g2.code} — PASS only if FAILED`);

const rev = await client.revokeSession({ wallet, signer: admin, session } as Parameters<typeof client.revokeSession>[0]);
record("G2 altana", `revoked ${JSON.stringify(rev).slice(0, 200)}`);
const g3 = await sendFromBudget(stored, "gate-07", gifts, { ...pick(), amount: 100_000n, expiresAt: exp });
record("G2 altana", `after revoke ${g3.status} — PASS only if FAILED; left ${formatUnits(BigInt(Math.round(Number((await balances(wallet.address)).USDT) * 1e6)), 6)} USDT`);

function pick() {
  const k = newClaimKey();
  return { id: k.id, claimKey: k.address };
}
