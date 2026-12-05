# API

Every route answers JSON. Errors are `{ "error": "<code>" }` with an HTTP status. Every request that changes something (anything but GET) must carry an `Origin` header matching the site, so another site cannot act with a giver's cookie.

## Setup

| Route | Who | Does |
|---|---|---|
| `POST /api/age` `{ dob }` | anyone, 10 an hour per IP | Neutral age check. Stores only pass or fail; a failure is remembered for the browser. |
| `GET /api/contract` | anyone | `{ ready, giftsContract, chainId }`. Setup stays closed until `ready`. |
| `POST /api/budget/key` | after the age check, 10 an hour per IP | Issues a session key for this setup only: `{ address, publicKey, giftsContract }`. The setup id stays in an httpOnly cookie. |
| `POST /api/budget` `{ displayName, session, grantTx }` | the same browser | Accepted only if the wallet holds this setup's key onchain, the key is not an admin key, and the session allows nothing beyond `approve` on USDT and `create` on the gift contract. Signs the giver in. |

## Giver (signed in)

| Route | Does |
|---|---|
| `GET /api/me` | Budget, spend this month, wallet balance, people, occasions, gifts, weekly counts. |
| `POST /api/parse` `{ text }` | Plain words to a form: person, amount, date, message, occasion, repeat. 40 an hour. Never schedules anything by itself. |
| `GET/POST /api/people`, `DELETE /api/people/:id` | The gift list. A person with gifts cannot be deleted. |
| `GET/POST /api/occasions`, `DELETE /api/occasions/:id` | Yearly occasions. |
| `POST /api/gifts` `{ personId \| personName, amount, dueDate, message }` | Schedules a gift after checking list, cap, end date and switch-off. |
| `POST /api/gifts/:id/send` | Sends now, through the same path as the daily run. |
| `GET /api/gifts/:id/link` | The gift link, decrypted for its giver only. |
| `POST /api/budget/revoked` `{ tx }` | Records a switch-off the giver signed with their passkey. |
| `POST /api/auth/challenge` | A one-time sign-in challenge, good for five minutes. 30 per 10 min per caller. |
| `POST /api/auth/passkey` `{ authenticatorData, clientDataJSON, signature, userHandle }` | Signs a giver in on any device. The passkey's user handle names its budget wallet; the signature must verify against an unexpired WebAuthn admin key that wallet holds on Celo, over an unused challenge, for this origin, with the person verified. Errors: `no_budget` (404), `not_your_passkey` (401), `challenge_expired`, `wrong_site`, `not_verified`, `not_a_minnly_passkey`. |
| `POST /api/auth/signout` | Ends the session. |

## Recipient

A gift id is public onchain, so none of these answer without proof from the link's key. `proof` is the claim key's signature over `Open Minnly gift <id>`.

| Route | Limits | Does |
|---|---|---|
| `POST /api/claim/:id/open` `{ proof }` | 60 per 10 min per IP | Amount, giver's name, message, status, return date. |
| `POST /api/claim/:id/quote` `{ choice, proof }` | 60 per 10 min per IP; answers cached 20 s | Live amounts and the exact terms to sign. `choice` is currency (with corridor), gold, dollars, or crypto (USDT, USDC, CELO). |
| `POST /api/claim/:id` `{ to, sig, choice, terms }` | 10 per 10 min per IP, 5 per gift | Claims to `to`. `sig` is EIP-712 over the terms. Refuses the zero address, token contracts, the gift contract and the agent. |
| `POST /api/claim/:id/pass` `{ newClaimKey, sig, name }` | as above | Moves the gift to a new key; the old link stops working. |

Every send from the agent wallet (claims, passes, returns) runs under one database lock, so two never share a nonce and a currency claim only forwards the balance change it caused.

## Agent and cron

| Route | Does |
|---|---|
| `GET /api/cron/daily` | `Authorization: Bearer $CRON_SECRET` (16+ characters, compared in constant time). Schedules this year's occasions, sends due gifts, returns gifts past their window. |
| `GET /api/agent/spend` | Public log of paid reads on buy. |
| `GET /.well-known/agent-registration.json` | ERC-8004 registration file. |
