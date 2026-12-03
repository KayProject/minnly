# Architecture

Minnly is a gifting agent on Celo mainnet. A giver sets a budget once; the agent sends each gift on its day; the recipient decides what the gift becomes.

## Parts

| Part | What it is |
|---|---|
| Web app | Next.js on Vercel: the giver's app, the gift page, the agent's public page, cron routes |
| Gift contract | `MinnlyGifts`, the only place gift funds sit between sending and claiming |
| Budget wallets | One Altana smart wallet per giver. The giver's admin key is a passkey; the agent holds a session key for that giver alone, derived from a server secret, with a spend cap, an allowlist (USDT approve, gift create) and an expiry. A budget is accepted only after the key is read back from the wallet onchain |
| Agent wallet | One address for the agent's own transactions: claims on the recipient's behalf, the currency route, returns, x402 payments, ERC-8004 identity |
| FX | Textile FX request-for-quote: USDT to cNGN, IDRX, wBRL, wARS, wCOP, wMXN |
| Gold and crypto swaps | Uniswap v3 on Celo (USDT/XAUT0 and others) |
| Chain reads | Chainstack Celo RPC bought per batch on buy, paid over x402; Forno as fallback |
| Plain words | A small language model turns "send Tolu $20 on Friday" into fields; the giver confirms every field |
| Database | Postgres: givers, people, occasions, gifts, claims, the buy log, the timeline |

## Flow

```
giver (passkey) ──► budget wallet ── session key (agent) ──┐
     │ "send Tolu $20 on Friday" ─► fields ─► confirm ─► DB │
                                                           ▼
cron / Send now ──► sender ──► budget wallet executes MinnlyGifts.create(hash, amount, expiry)
                                                           │
recipient ──► /g/<secret> ──► live quote ──► claim ────────┤
                                                           ▼
        dollars / USDT ─► recipient          gold ─► pool swap, recipient = wallet
        local currency ─► agent ─► Textile swap ─► recipient (split to dollars if depth is short)
                                                           │
60 days unclaimed ─► refund ─► giver's budget wallet       │
every chain read ─► Chainstack via buy (x402) ─► buy log   │
```

## The gift contract

- `create(claimHash, amount, expiresAt)` pulls USDT from the budget wallet and records the giver.
- `claimDirect(secret, to)` pays USDT to `to`.
- `claimGold(secret, to, minOut)` swaps to gold with `to` as the recipient.
- `claimToSettlement(secret, to, localPart)` sends `localPart` to the agent for the currency swap and the rest to `to`; the `ClaimRouted` event lets anyone match the agent's swap to the claim.
- `pass(secret, newClaimHash)` hands an unclaimed gift to someone else.
- `refund(id)` after expiry, callable by anyone, pays the giver.

There is no owner withdrawal, no upgrade and no pause. The link carries a 32-byte secret; the contract stores only its hash.

**Known weakness.** In the local-currency route the agent holds the converted portion for one transaction before the swap. If the swap fails, the agent sends it to the recipient as USDT and records the reason. The other routes never pass through the agent.

## Limits and what enforces them

| Limit | Enforced by |
|---|---|
| Monthly total | Altana session spend cap, onchain |
| End date | Altana session expiry, onchain |
| Budget only becomes gifts | Altana allowlist = the gift contract, onchain |
| Who receives | The giver's people list, checked by Minnly before every send (recipient wallets are unknown until claim) |
| Stopping the agent | Revoke, one transaction by the giver |

## Attribution

Every transaction carries the ERC-8021 tag: agent-wallet transactions through the chain client's data suffix, budget-wallet transactions through the Altana client's app code, Textile swaps by appending the tag to the swap calldata.

## Failure handling

- A send that crashes leaves the gift `sending`; the next run checks the chain for the gift before trying again, so no gift is sent twice.
- A quote expires after 30 seconds and is fetched again.
- Thin local-currency depth becomes a split, shown before the recipient confirms.
- If the paid RPC is unavailable, reads fall back to Forno and the log says so.
