-- 810 LockIn beta: core schema.
-- Lives in its own `lockin` schema so it never collides with other apps in the same project.
-- All currency amounts are BIGINT micro-units (1 coin = 1,000,000). See lib/engine.

create schema if not exists lockin;
set search_path = lockin;

create extension if not exists pgcrypto;

-- ---------- users & wallets ----------

create table users (
  id            uuid primary key default gen_random_uuid(),
  privy_did     text not null unique,
  handle        text unique,
  display_name  text,
  created_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

create table wallets (
  user_id   uuid not null references users(id),
  currency  text not null check (currency in ('GEMS', 'SWEEPS')),
  balance   bigint not null default 0 check (balance >= 0),
  primary key (user_id, currency)
);

create table admin_users (
  user_id  uuid primary key references users(id),
  role     text not null check (role in ('viewer', 'operator', 'superadmin')),
  created_at timestamptz not null default now()
);

-- ---------- double-entry ledger ----------
-- Every balance change is a set of entries sharing a txn_id whose amounts sum to zero.
-- Accounts are text keys: 'user:<uuid>', 'pool:<uuid>', 'protocol', 'faucet',
-- 'creator:<handle>', 'sponsor:<id>'. wallets.balance caches the 'user:' accounts.

create table ledger_entries (
  id          bigserial primary key,
  txn_id      uuid not null,
  account     text not null,
  currency    text not null check (currency in ('GEMS', 'SWEEPS')),
  amount      bigint not null check (amount <> 0),
  kind        text not null,
  ref_id      uuid,
  created_at  timestamptz not null default now()
);
create index ledger_entries_txn_idx on ledger_entries (txn_id);
create index ledger_entries_account_idx on ledger_entries (account, currency);

create function ledger_txn_balanced() returns trigger language plpgsql as $$
declare
  imbalance bigint;
begin
  select coalesce(sum(amount), 0) into imbalance
    from lockin.ledger_entries
   where txn_id = new.txn_id and currency = new.currency;
  if imbalance <> 0 then
    raise exception 'ledger txn % is unbalanced by % (%)', new.txn_id, imbalance, new.currency;
  end if;
  return null;
end $$;

create constraint trigger ledger_txn_balanced
  after insert on ledger_entries
  deferrable initially deferred
  for each row execute function ledger_txn_balanced();

create function ledger_append_only() returns trigger language plpgsql as $$
begin
  raise exception 'ledger_entries is append-only';
end $$;

create trigger ledger_no_update before update or delete on ledger_entries
  for each row execute function ledger_append_only();

-- ---------- markets & pools ----------

create table markets (
  id                    uuid primary key default gen_random_uuid(),
  status                text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  platform              text not null check (platform in ('TIKTOK', 'INSTAGRAM', 'YOUTUBE', 'TWITCH', 'X')),
  source_url            text not null,
  creator_handle        text not null,
  metric_key            text not null check (metric_key in ('VIEWS', 'LIKES', 'SHARES', 'SAVES', 'COMMENTS', 'PEAK_VIEWERS')),
  threshold             bigint not null check (threshold > 0),
  baseline_value        bigint not null default 0 check (baseline_value >= 0),
  question              text not null,
  criteria_text         text not null,
  category              text,
  media_url             text,
  opens_at              timestamptz not null,
  close_at              timestamptz not null,
  resolve_by            timestamptz not null,
  market_creator_account text,
  post_creator_account   text,
  final_value           bigint,
  evidence_url          text,
  outcome               text check (outcome in ('YES', 'NO')),
  void_reason           text,
  resolved_at           timestamptz,
  resolved_by           uuid references users(id),
  created_by            uuid references users(id),
  created_at            timestamptz not null default now(),
  check (close_at > opens_at),
  check (resolve_by >= close_at),
  check (threshold > baseline_value)
);
create index markets_status_close_idx on markets (status, close_at);

create table pools (
  id            uuid primary key default gen_random_uuid(),
  market_id     uuid not null references markets(id),
  currency      text not null check (currency in ('GEMS', 'SWEEPS')),
  type          text not null check (type in ('STANDARD', 'CREATOR_BOOSTED')),
  status        text not null default 'open' check (status in ('draft', 'open', 'locked', 'resolving', 'settled', 'voided')),
  yes_stakes    bigint not null default 0 check (yes_stakes >= 0),
  no_stakes     bigint not null default 0 check (no_stakes >= 0),
  seed          bigint not null default 0 check (seed >= 0),
  seed_sponsor  text,
  close_at      timestamptz not null,
  created_at    timestamptz not null default now(),
  unique (market_id, currency),
  check (seed = 0 or type = 'CREATOR_BOOSTED'),
  check (seed = 0 or seed_sponsor is not null)
);
create index pools_status_close_idx on pools (status, close_at);

create table contributions (
  id               uuid primary key default gen_random_uuid(),
  pool_id          uuid not null references pools(id),
  user_id          uuid references users(id),
  kind             text not null check (kind in ('STAKE', 'SEED')),
  side             text check (side in ('YES', 'NO')),
  amount           bigint not null check (amount > 0),
  idempotency_key  text not null,
  referral_code    text,
  created_at       timestamptz not null default now(),
  check ((kind = 'STAKE' and side is not null and user_id is not null) or (kind = 'SEED' and side is null)),
  unique (pool_id, idempotency_key)
);
create index contributions_pool_idx on contributions (pool_id);
create index contributions_user_idx on contributions (user_id, created_at desc);

-- ---------- fees, settlement ----------

create table fee_settings (
  id                  bigserial primary key,
  protocol_bps        bigint not null check (protocol_bps between 0 and 10000),
  market_creator_bps  bigint not null check (market_creator_bps between 0 and 10000),
  post_creator_bps    bigint not null check (post_creator_bps between 0 and 10000),
  effective_from      timestamptz not null default now(),
  created_by          uuid references users(id),
  created_at          timestamptz not null default now(),
  check (protocol_bps + market_creator_bps + post_creator_bps <= 10000)
);
insert into fee_settings (protocol_bps, market_creator_bps, post_creator_bps, effective_from)
values (300, 100, 100, '2000-01-01');

create table settlements (
  pool_id             uuid primary key references pools(id),
  result              text not null check (result in ('SETTLED', 'VOIDED')),
  outcome             text check (outcome in ('YES', 'NO')),
  void_reason         text,
  prize_pool          bigint not null,
  winning_stakes      bigint,
  dust                bigint not null default 0,
  protocol_bps        bigint,
  market_creator_bps  bigint,
  post_creator_bps    bigint,
  ledger_txn_id       uuid not null,
  settled_at          timestamptz not null default now()
);

create table payouts (
  contribution_id  uuid primary key references contributions(id),
  pool_id          uuid not null references pools(id),
  user_id          uuid references users(id),
  kind             text not null check (kind in ('WIN', 'REFUND')),
  gross            bigint not null,
  fee_protocol     bigint not null default 0,
  fee_market       bigint not null default 0,
  fee_post         bigint not null default 0,
  net              bigint not null check (net >= 0),
  created_at       timestamptz not null default now()
);
create index payouts_user_idx on payouts (user_id, created_at desc);

-- ---------- claims, metrics, audit ----------

create table daily_claims (
  user_id     uuid not null references users(id),
  claim_date  date not null,
  streak      integer not null check (streak >= 1),
  amount      bigint not null check (amount > 0),
  created_at  timestamptz not null default now(),
  primary key (user_id, claim_date)
);

create table metric_snapshots (
  id           bigserial primary key,
  market_id    uuid not null references markets(id),
  value        bigint not null check (value >= 0),
  source       text not null,
  captured_at  timestamptz not null default now()
);
create index metric_snapshots_market_idx on metric_snapshots (market_id, captured_at desc);

create table audit_log (
  id         bigserial primary key,
  actor_id   uuid references users(id),
  action     text not null,
  target_id  text,
  details    jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- ---------- lockdown ----------
-- Clients never touch these tables directly; only the server (service connection) does.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'lockin' loop
    execute format('alter table lockin.%I enable row level security', t);
  end loop;
end $$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on schema lockin from anon;
    revoke all on all tables in schema lockin from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on schema lockin from authenticated;
    revoke all on all tables in schema lockin from authenticated;
  end if;
end $$;

alter function ledger_txn_balanced() set search_path = lockin;
alter function ledger_append_only() set search_path = lockin;
