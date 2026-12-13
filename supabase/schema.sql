-- 810 Social Attention Markets — Supabase PostgreSQL Schema
-- Run this once in your Supabase SQL Editor (https://supabase.com/dashboard/project/_/sql)

create table if not exists public.app_players (
  player_id text primary key,
  handle text not null,
  handle_lower text unique,
  provider text not null,
  display_name text not null,
  email text unique,
  password_hash text,
  auth_method text,
  external_user_id text unique,
  cc_balance integer not null default 25000,
  xp integer not null default 100,
  daily_claimed boolean not null default false,
  last_daily_claim_date text,
  liked_market_ids jsonb not null default '[]'::jsonb,
  followed_handles jsonb not null default '[]'::jsonb,
  clicked_market_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.app_players add column if not exists xp integer not null default 100;
alter table public.app_players add column if not exists handle_lower text;
alter table public.app_players add column if not exists password_hash text;
alter table public.app_players add column if not exists external_user_id text;
alter table public.app_players add column if not exists clicked_market_ids jsonb not null default '[]'::jsonb;
alter table public.app_players add column if not exists created_at timestamptz not null default now();

create unique index if not exists idx_app_players_email on public.app_players(email) where email is not null;
create unique index if not exists idx_app_players_handle_lower on public.app_players(handle_lower) where handle_lower is not null;
create unique index if not exists idx_app_players_external_user_id on public.app_players(external_user_id) where external_user_id is not null;

create table if not exists public.app_sessions (
  token_hash text primary key,
  player_id text not null references public.app_players(player_id) on delete cascade,
  expires_at bigint not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_app_sessions_player_id on public.app_sessions(player_id);

create table if not exists public.app_otp_challenges (
  email text primary key,
  code_hash text not null,
  handle_hint text,
  attempts integer not null default 0,
  expires_at bigint not null
);

create table if not exists public.app_bids (
  id text primary key,
  player_id text not null references public.app_players(player_id) on delete cascade,
  market_id text not null,
  market_question text not null,
  creator_handle text not null,
  side text not null check (side in ('YES', 'NO')),
  amount integer not null,
  coin text not null default 'CC',
  entry_multiplier numeric not null,
  created_at text not null,
  settled boolean not null default false,
  won boolean,
  payout integer,
  updated_at timestamptz not null default now()
);

create index if not exists idx_app_bids_player_id on public.app_bids(player_id);
create index if not exists idx_app_bids_market_id on public.app_bids(market_id);

create table if not exists public.app_markets (
  id text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);
