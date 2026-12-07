-- Minnly schema. Amounts are integer token base units (USDT: 6 decimals).
create extension if not exists pgcrypto;

create table if not exists givers (
  id uuid primary key default gen_random_uuid(),
  budget_wallet text unique not null,
  display_name text not null,
  created_at timestamptz not null default now()
);

create table if not exists budgets (
  giver_id uuid primary key references givers(id),
  session_json jsonb not null,
  cap_units bigint not null,
  period text not null default 'month',
  expires_at timestamptz not null,
  grant_tx text,
  revoked_at timestamptz
);

create table if not exists people (
  id uuid primary key default gen_random_uuid(),
  giver_id uuid not null references givers(id),
  name text not null,
  note text,
  created_at timestamptz not null default now()
);
create unique index if not exists people_giver_name on people (giver_id, lower(name));

create table if not exists occasions (
  id uuid primary key default gen_random_uuid(),
  giver_id uuid not null references givers(id),
  person_id uuid not null references people(id),
  kind text not null,
  month int not null check (month between 1 and 12),
  day int not null check (day between 1 and 31),
  amount_units bigint not null check (amount_units > 0),
  message text check (char_length(message) <= 280),
  active boolean not null default true
);

create table if not exists gifts (
  id uuid primary key default gen_random_uuid(),
  giver_id uuid not null references givers(id),
  person_id uuid not null references people(id),
  occasion_id uuid references occasions(id),
  amount_units bigint not null check (amount_units > 0),
  message text check (char_length(message) <= 280),
  due_at timestamptz not null,
  status text not null default 'scheduled'
    check (status in ('scheduled','sending','waiting','claimed','passed','returned','failed')),
  chain_id text unique,           -- bytes32 gift id in the contract
  claim_key text,                 -- public address of the link key
  secret_enc bytea,               -- link key, encrypted; deleted when the gift settles
  create_tx text,
  settled_tx text,
  expires_at timestamptz,
  failure text,
  created_at timestamptz not null default now()
);
create index if not exists gifts_due on gifts (status, due_at);
create index if not exists gifts_expiry on gifts (status, expires_at);

create table if not exists claims (
  gift_id uuid primary key references gifts(id),
  recipient text not null,
  route text not null check (route in ('currency','gold','dollars','crypto','pass')),
  token text not null,
  quote_json jsonb not null,
  local_units bigint not null default 0,
  usd_units bigint not null default 0,
  out_units numeric,
  txs text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists buy_calls (
  id uuid primary key default gen_random_uuid(),
  service text not null,
  purpose text not null,
  gift_id uuid references gifts(id),
  paid boolean not null,
  fallback boolean not null,
  error text,
  created_at timestamptz not null default now()
);

create table if not exists events (
  id bigserial primary key,
  gift_id uuid references gifts(id),
  kind text not null,
  detail jsonb,
  created_at timestamptz not null default now()
);

-- One row per hot wallet; the sender holds it while it signs, so two servers never race a nonce.
create table if not exists wallet_lease (
  wallet text primary key,
  holder text,
  until timestamptz
);

create table if not exists sessions (
  token_hash text primary key,
  giver_id uuid not null references givers(id),
  expires_at timestamptz not null
);

create table if not exists auth_challenges (
  nonce text primary key,
  wallet text not null,
  expires_at timestamptz not null
);

-- One row per budget setup. Each setup gets its own session key, derived on the server from the
-- setup id, so a budget is only accepted from the browser that was issued that key.
create table if not exists setups (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  used_at timestamptz
);

-- Fixed-window request counters for rate limits.
create table if not exists rate_limits (
  bucket text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (bucket, window_start)
);

-- Short-lived quotes, so repeat requests for the same choice do not pay for new chain reads.
create table if not exists quote_cache (
  cache_key text primary key,
  body jsonb not null,
  expires_at timestamptz not null
);

alter table budgets add column if not exists key_id uuid references setups(id);

-- The name each person knows the giver by ("Mum", "Uncle Seun"), and the name a gift was sent under.
alter table people add column if not exists from_name text check (char_length(from_name) <= 40);
alter table gifts add column if not exists from_name text check (char_length(from_name) <= 40);
alter table givers alter column display_name set default '';
alter table givers drop column if exists passkey_id;
alter table givers drop column if exists age_ok;
-- Monday of the last week a summary notification went out, so a cron rerun never sends it twice.
alter table givers add column if not exists summary_week date;

-- One-time sign-in challenges; deleted when answered.
create table if not exists signin_challenges (
  challenge_hash text primary key,
  expires_at timestamptz not null
);

-- Altana's key registration fee, paid in CELO. Minnly sends the CELO to a new budget wallet before
-- its first grant, once per wallet, and the giver pays it back in USDT before the budget is saved.
create table if not exists setup_fees (
  wallet text primary key,
  setup_id uuid not null references setups(id),
  fee_units numeric not null,
  front_wei numeric not null,
  front_tx text,
  paid_tx text unique,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
alter table budgets add column if not exists paused_at timestamptz;

-- The address a gift is emailed to on its day. Optional; without it the giver shares the link.
alter table people add column if not exists email text check (char_length(email) <= 254);

-- One row per gift per channel: claims the send so a gift is delivered once, and keeps the outcome.
create table if not exists deliveries (
  gift_id uuid not null references gifts(id),
  channel text not null check (channel in ('email','whatsapp')),
  status text not null check (status in ('sending','sent','failed','stopped')),
  tries int not null default 1,
  provider_id text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (gift_id, channel)
);

-- The WhatsApp number a gift is sent to on its day, digits only in international form.
alter table people add column if not exists whatsapp text check (whatsapp ~ '^[1-9][0-9]{7,14}$');
alter table deliveries drop constraint if exists deliveries_channel_check;
alter table deliveries add constraint deliveries_channel_check check (channel in ('email','whatsapp'));

-- Addresses that asked Minnly to stop emailing, as keyed hashes; the address itself is not kept here.
create table if not exists mail_stops (
  stop_key text primary key,
  created_at timestamptz not null default now()
);

-- 'stopped' marks a channel the person opted out of, so the daily retry passes it by.
alter table deliveries drop constraint if exists deliveries_status_check;
alter table deliveries add constraint deliveries_status_check check (status in ('sending','sent','failed','stopped'));

-- WhatsApp numbers that replied STOP, as HMACs of the number. START removes the row.
create table if not exists wa_stops (
  stop_key text primary key,
  created_at timestamptz not null default now()
);

-- Browsers a giver turned notifications on in. Removed when the push service says the endpoint is gone.
create table if not exists push_subs (
  endpoint text primary key check (char_length(endpoint) <= 1000),
  giver_id uuid not null references givers(id),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index if not exists push_subs_giver on push_subs (giver_id);

-- Naira paid into a Nigerian bank account through Fonbnk. The whole gift goes to the agent wallet,
-- which pays the order's deposit address, so a refund comes back to the agent and can be paid again.
alter table claims drop constraint if exists claims_route_check;
alter table claims add constraint claims_route_check check (route in ('currency','gold','dollars','crypto','pass','bank'));
create table if not exists payouts (
  gift_id uuid primary key references gifts(id),
  provider text not null default 'fonbnk',
  order_id text unique,
  attempt int not null default 1,
  status text not null default 'ordering'
    check (status in ('ordering','held','sending','paid','refunded','problem')),
  provider_status text,
  bank_code text not null,
  bank_name text,
  account_last4 text not null,
  details_enc bytea,              -- account number, phone and email, encrypted; deleted once paid
  usdt_units bigint not null,
  naira numeric,
  deposit_address text,
  deposit_tx text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payouts_status on payouts (status, updated_at);
