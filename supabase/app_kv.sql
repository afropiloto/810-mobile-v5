-- Market and admin-setting storage, reached only through secret-checked functions.
-- Applied to the lee@810 project as migration "app_market_storage".
create table if not exists public.app_kv (
  id text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_kv enable row level security;
revoke all on public.app_kv from anon, authenticated;
-- functions app_kv_list(p_secret) and app_kv_put(p_secret, p_id, p_payload):
-- see the migration; both check p_secret against public.demo_secret.
