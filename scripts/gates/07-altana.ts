import { signerFromPrivateKey } from "@altananetwork/sdk";
import { encodeFunctionData, erc20Abi, formatUnits, type Address } from "viem";
import { generatePrivateKey } from "viem/accounts";
import { sendTagged } from "@/lib/chain/agent";
import { USDT } from "@/lib/chain/constants";
import { altana, budgetPermissions, sendFromBudget } from "@/lib/budget/altana";
import { sessionKeyFor } from "@/lib/budget/keys";
import { newClaimKey } from "@/lib/gifts/claimKey";
import { serializeSession } from "@altananetwork/sdk";
import { balances, explorer, need, record } from "./lib";

// G2 + G3: a test budget wallet with a 1.5 USDT monthly cap. Gift 1 (1 USDT) must go through;
// gift 2 (1 USDT) must fail on the cap; after revoking, nothing moves. Reports the grant cost.
const gifts = need("GIFTS_CONTRACT") as Address;
const client = altana();
const admin = signerFromPrivateKey(generatePrivateKey());
const wallet = await client.createWallet({ signer: admin });
record("G2 altana", `budget wallet ${wallet.address}`);

await sendTagged({ to: USDT, data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [wallet.address, 2_600_000n] }), purpose: "fund-test-budget" });
const before = await balances(wallet.address);

need("SESSION_SIGNER_KEY");
const sessionSigner = signerFromPrivateKey(sessionKeyFor("gate-07"));
const session = await client.grantSession({
  wallet,
  signer: admin,
  sessionSigner,
  permissions: budgetPermissions(gifts, 1_500_000n),
  expiry: Math.floor(Date.now() / 1000) + 7 * 24 * 3600,
  feeToken: USDT,
} as Parameters<typeof client.grantSession>[0]);
const after = await balances(wallet.address);
record("G2 altana", `granted ${explorer(session.transactionHash ?? "")}; USDT ${before.USDT} -> ${after.USDT}, CELO ${before.CELO} -> ${after.CELO}`);

const stored = serializeSession(session);
const exp = Math.floor(Date.now() / 1000) + 3600;
const g1 = await sendFromBudget(stored, "gate-07", gifts, { ...pick(), amount: 1_000_000n, expiresAt: exp });
record("G3 cap", `gift 1 ${g1.status} ${explorer(g1.hash ?? "")}`);
const g2 = await sendFromBudget(stored, "gate-07", gifts, { ...pick(), amount: 1_000_000n, expiresAt: exp });
record("G3 cap", `gift 2 (over cap) ${g2.status} code ${g2.code} — PASS only if FAILED`);

const rev = await client.revokeSession({ wallet, signer: admin, session } as Parameters<typeof client.revokeSession>[0]);
record("G2 altana", `revoked ${JSON.stringify(rev).slice(0, 200)}`);
const g3 = await sendFromBudget(stored, "gate-07", gifts, { ...pick(), amount: 100_000n, expiresAt: exp });
record("G2 altana", `after revoke ${g3.status} — PASS only if FAILED; left ${formatUnits(BigInt(Math.round(Number((await balances(wallet.address)).USDT) * 1e6)), 6)} USDT`);

function pick() {
  const k = newClaimKey();
  return { id: k.id, claimKey: k.address };
}
