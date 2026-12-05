# Database

Postgres. Amounts are integers in token base units (USDT has 6 decimals) and are formatted in one place.

## Tables

### givers
| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| budget_wallet | text unique | Altana wallet address |
| display_name | text | Shown on gift pages |
| created_at | timestamptz | |

### budgets
| Column | Type | Notes |
|---|---|---|
| giver_id | uuid pk fk | |
| session_json | jsonb | The granted session: wallet, session public key, permissions, expiry. No key material |
| key_id | uuid fk setups | Which setup's derived key the session was granted to |
| cap_units | bigint | Per period |
| period | text | `month` |
| expires_at | timestamptz | |
| grant_tx | text | |
| revoked_at | timestamptz null | |

### people
`id uuid pk, giver_id fk, name text, note text, created_at`. Unique `(giver_id, lower(name))`.

### occasions
`id uuid pk, giver_id fk, person_id fk, kind text, month int, day int, amount_units bigint, message text, active boolean`.

### gifts
| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| giver_id, person_id | fk | |
| occasion_id | fk null | |
| amount_units | bigint | |
| message | text | Up to 280 characters |
| due_at | timestamptz | |
| status | text | scheduled, sending, waiting, claimed, passed, returned, failed |
| claim_hash | text unique | keccak256 of the link secret |
| secret_enc | bytea null | Encrypted; deleted when the gift settles |
| chain_gift_id | bigint null | Id in the gift contract |
| create_tx, settled_tx | text null | |
| expires_at | timestamptz null | 60 days after sending |
| failure | text null | |

Index `(status, due_at)` for the sender, `(status, expires_at)` for the return sweep.

### claims
`gift_id pk fk, recipient text, route text (currency|gold|dollars|crypto|pass), token text, quote_json jsonb, local_units bigint, usd_units bigint, out_units numeric, txs text[], created_at`.

### buy_calls
`id uuid pk, service text, purpose text (send|claim|return|read), gift_id fk null, cost_units bigint, payment_ref text, fallback boolean, created_at`.

### events
`id bigserial pk, gift_id fk, kind text, detail jsonb, created_at`. Feeds the giver's timeline and the weekly summary.

## Locking

The sender takes `SELECT … FOR UPDATE SKIP LOCKED` on due gifts and moves each to `sending` inside the same transaction, so two cron runs never take the same gift.

### setups
`id uuid pk, created_at, used_at`. One per budget setup. The session key for a setup is derived on the server from `SESSION_SIGNER_KEY` and the id, so it is never stored. A setup is used once and expires after an hour.

### signin_challenges
One-time sign-in challenges: `challenge_hash` (sha256, pk), `expires_at` (five minutes). A row is deleted when answered, so each challenge signs in once. Sign-in stores nothing about the passkey: its public key is read from the budget wallet on Celo each time.

### rate_limits
`bucket text, window_start timestamptz, hits int`, primary key `(bucket, window_start)`. Buckets hold a hashed IP or a giver id, never a raw IP.

### quote_cache
`cache_key text pk, body jsonb, expires_at`. Recent quotes per gift and choice, so repeated requests do not pay for new chain reads.

