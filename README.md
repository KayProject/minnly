# Minnly

Minnly is a gifting agent on Celo. You set a gifting budget once, tell it who and when ("Mum's birthday 14 March, $25", "send Tolu $20 on Friday"), and on the day it sends the gift as a link with your message. The person who opens the link chooses what the gift becomes: their own currency, gold, dollars, crypto sent to a wallet they already use, or a gift passed on to someone else. Nothing expires on them, and a gift nobody opens comes back to you in full after 60 days.

Minnly is free while it launches.

## How it works

**The budget stays in your wallet.** Setup creates a passkey wallet with Altana (Face ID, Touch ID or a screen lock, no seed phrase). You add USDT on Celo, then grant a session key made for your budget alone. It can call exactly two functions: `approve` on USDT and `create` on the Minnly gift contract. The session carries a monthly spending cap and an end date, and Celo enforces both. Switching the agent off is one revoke transaction signed with your passkey; your USDT never leaves your wallet until a gift is created.

**Plain words become a form, never an action.** What you type ("send Tolu $20 for her birthday on Friday") goes to a regex parser first and a small Groq model second, which only fills in person, amount, date and message. You confirm the form before anything is scheduled, and the server checks every gift against your list, cap and end date again before sending.

**Each gift has its own key.** When a gift is due, the agent creates it in `MinnlyGifts` from your budget, under a fresh claim key. The private half of that key lives only in the link's `#` fragment, which browsers never send to a server. Claiming means signing the exact terms (route, recipient, token, minimum out) with that key as EIP-712 typed data, so nobody who sees the claim in flight can redirect it.

**The recipient chooses at live prices.**

- Their own currency converts on Textile FX: cNGN, IDRX, wBRL, wARS, wCOP and wMXN. When there isn't enough of a currency on offer, the contract splits the gift: the part that can convert goes to the agent to settle on Textile and forward, and the rest arrives as USDT in the same claim.
- Gold swaps USDT to XAUT0 through the Uniswap v3 pool on Celo.
- Dollars arrive as USDT. Crypto can be USDT, USDC or CELO.
- Pass it on replaces the claim key with a new one and gives back a new link; the old link stops working.

The agent pays the network fee on every claim and return in USDT through Celo's fee-currency adapter, so recipients never need CELO.

**The agent pays for what it reads.** Chain reads go through Chainstack's Celo RPC on buy, paid per batch over x402 in USDT, and fall back to Forno if a payment fails. Every paid call is logged with its purpose and shown at `/agent`. Every transaction the agent sends carries the event's ERC-8021 attribution tag.

## Security

- Gift links work like cash, so the key that claims a gift lives only after the `#` in the link, which browsers never send to a server. Gift ids are public onchain, so the server shows a gift's name, message and amount only to someone who signs with that key, and quotes need the same signature.
- A claim is signed over its exact terms (route, recipient, token, minimum out), so nobody who sees it in flight can redirect it. The page asks the recipient to confirm the amount and address before anything moves, and refuses addresses that can't use the money, such as token contracts.
- Each budget's session key is derived on the server from a secret and that setup's id, and never stored. The server accepts a budget only when the wallet onchain holds the key issued to that browser, so nobody can register a budget against someone else's wallet.
- Every send from the agent wallet runs under one database lock, so two claims never share a nonce or mix up a currency conversion.
- Requests that change anything must come from the site itself. Public routes are rate-limited by hashed IP, the daily job needs a secret compared in constant time, and pages ship a content security policy that allows only Minnly's own scripts and forbids framing.

## Proof

- Contract tests: 18 pass, including a fuzz test that funds only ever reach the recipient, the settlement address or the giver, and an EIP-712 digest vector that matches the TypeScript signer byte for byte.
- Two fork tests claim a gift as gold and as USDC through the real Celo Uniswap pools (run with `--fork-url`, below).
- App tests: 22 pass (split maths, claim signing, the plain-words parser, per-setup keys, the open-gift signature, secret comparison, the age check).
- Live quote for a $20 gift on 3 December 2026: 4,243 cNGN for the convertible part plus 17.06 USDT, 0.00536 oz of gold, or 40.5 CELO.

| What | Address |
|---|---|
| Agent wallet | `0xB8c564806Ec9DbC3eFb4B843Ecc62164F14C9161` |
| ERC-8004 identity registry | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` |
| Uniswap v3 SwapRouter02 | `0x5615CDAb10dc425a742d643d949a7F474C01abc4` |
| USDT fee-currency adapter | `0x0E2A3e05bc9A16F5292A6170456A710cb89C6f72` |

## Run it

You need Node 20 or later, pnpm, Postgres and Foundry.

```bash
pnpm install
cp .env.example .env          # fill in the values, see Configuration
createdb minnly
pnpm db:schema
pnpm test
pnpm contracts:test
pnpm dev
```

Fork tests against Celo mainnet:

```bash
cd contracts && forge test --fork-url https://forno.celo.org
```

The gate scripts in `scripts/gates/` exercise each mainnet path once with small amounts from the agent wallet (attribution tag, a paid read on buy, deploy, a gold claim, a Textile conversion, ERC-8004 registration, an Altana session with a cap). Run one with:

```bash
pnpm gate scripts/gates/00-status.ts
```

The daily job at `/api/cron/daily` schedules this year's occasions, sends gifts that are due and returns unopened gifts past their window. On Vercel it runs from `vercel.json`; elsewhere call it with `Authorization: Bearer $CRON_SECRET`.

## Configuration

Every setting is listed in `.env.example` with a one-line description. The ones the app cannot start a gift without are `DATABASE_URL`, `AGENT_MNEMONIC`, `SESSION_SIGNER_KEY`, `GIFT_SECRET_KEY`, `GIFTS_CONTRACT` and `PUBLIC_ORIGIN`. Set `BUY_READS=0` to read from Forno only.

## Layout

```
contracts/          MinnlyGifts.sol and its Foundry tests
docs/               architecture, database, API and brand guide
scripts/gates/      one script per mainnet check
src/app/            pages and API routes (Next.js App Router)
src/lib/chain/      addresses, the agent signer, paid reads over buy
src/lib/gifts/      claim keys and signing, quotes, Textile settlement, the parser
src/lib/budget/     Altana sessions, server and browser side
src/lib/server/     gifts, recipients, auth, budgets
src/ui/             design tokens, the shared button and dropdown, page parts
```
