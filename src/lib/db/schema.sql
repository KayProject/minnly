-- Minnly schema. Amounts are integer token base units (USDT: 6 decimals).
create extension if not exists pgcrypto;

create table if not exists givers (
  id uuid primary key default gen_random_uuid(),
  budget_wallet text unique not null,
  display_name text not null,
  passkey_id text,
  age_ok boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists budgets (
  giver_id uuid primary key references givers(id),
  session_enc bytea not null,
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
