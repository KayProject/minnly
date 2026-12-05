import { CELO, serializeSession, signerFromPrivateKey } from "@altananetwork/sdk";
import { encodeFunctionData, erc20Abi, formatUnits, type Address } from "viem";
import { sendTagged } from "@/lib/chain/agent";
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
const celoHeld = BigInt(Math.round(Number((await balances(wallet.address)).CELO) * 1e18));
if (celoHeld < fee * 2n) throw new Error(`budget wallet ${wallet.address} needs ${formatUnits(fee * 2n, 18)} CELO for registration, holds ${formatUnits(celoHeld, 18)}`);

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
