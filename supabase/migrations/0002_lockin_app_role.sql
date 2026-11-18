-- 810 LockIn beta: the role the app connects as.
-- Least privilege: data access in schema `lockin` only, nothing in `public` or any other schema.
-- RLS stays enabled on every table; this role gets an explicit allow-all policy per table
-- (the app enforces per-user rules itself), while anon/authenticated stay locked out.
-- The role is created NOLOGIN here; its password and LOGIN are set out of band, never in git.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'lockin_app') then
    create role lockin_app nologin;
  end if;
end $$;

grant usage on schema lockin to lockin_app;
grant select, insert, update, delete on all tables in schema lockin to lockin_app;
grant usage, select on all sequences in schema lockin to lockin_app;
alter default privileges in schema lockin grant select, insert, update, delete on tables to lockin_app;
alter default privileges in schema lockin grant usage, select on sequences to lockin_app;

-- The ledger is append-only: the app may only insert into it.
revoke update, delete on lockin.ledger_entries from lockin_app;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'lockin' loop
    execute format('drop policy if exists lockin_app_all on lockin.%I', t);
    execute format('create policy lockin_app_all on lockin.%I to lockin_app using (true) with check (true)', t);
  end loop;
end $$;

alter role lockin_app set search_path = lockin;
