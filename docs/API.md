# API

All routes are on the web app. Amounts in requests and responses are decimal strings in USDT unless named `*_units`.

## Giver

### POST /api/parse
Reads plain words into fields. Nothing is saved.
```json
{ "text": "send Tolu $20 for her birthday on Friday" }
→ { "person": "Tolu", "amount": "20", "date": "2026-12-04", "message": null, "occasion": "birthday", "unknown": [] }
```
`unknown` lists fields the giver must fill before confirming.

### POST /api/gifts
Creates a scheduled gift for a person on the giver's list.
```json
{ "personId": "…", "amount": "20", "dueDate": "2026-12-04", "message": "Happy birthday" }
→ { "id": "…", "status": "scheduled", "dueAt": "…" }
```
Errors: `not_on_list`, `over_cap`, `budget_revoked`, `budget_expired`.

### POST /api/gifts/:id/send
Sends a scheduled gift now.
`→ { "status": "waiting", "tx": "0x…", "link": "https://…/g/…" }`

### GET /api/gifts/:id/link
Returns the link again while the gift is unclaimed.

### POST /api/budget/revoke-record
Records a revoke the giver signed in the browser. `{ "tx": "0x…" }`

### People and occasions
`GET/POST/DELETE /api/people`, `GET/POST/PATCH/DELETE /api/occasions`.

## Recipient

### GET /api/gifts/quote?secret=…&route=currency&token=cNGN
```json
→ { "amount": "20", "route": "currency", "token": "cNGN",
    "local": { "usdt": "3.99", "out": "5750.12" }, "dollars": "16.01",
    "expiresAt": "…" }
```
Routes: `currency` (with `token`), `gold`, `dollars`, `crypto` (with `token`: USDT, USDC, CELO).

### POST /api/gifts/claim
```json
{ "secret": "…", "route": "gold", "to": "0x…", "quoteId": "…" }
→ { "status": "claimed", "txs": ["0x…"], "received": [{ "token": "XAUT0", "amount": "0.005397" }] }
```
Errors: `already_claimed`, `returned`, `quote_expired`, `bad_address`.

### POST /api/gifts/pass
`{ "secret": "…", "name": "Ada" } → { "link": "https://…/g/…" }`

## Agent and cron

| Route | Purpose |
|---|---|
| `GET /api/cron/due` | Sends due gifts. Header `Authorization: Bearer $CRON_SECRET` |
| `GET /api/cron/returns` | Refunds gifts past their window |
| `GET /api/agent/spend` | Public buy spend log |
| `GET /.well-known/agent-registration.json` | ERC-8004 registration file |
