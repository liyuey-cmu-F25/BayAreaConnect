-- Bay Area Together · Supabase schema
-- Run ONCE in Supabase → SQL Editor → New query → paste → Run. Safe to re-run.
--
-- Every shelter, site, activity, occurrence, shift, assignment, registration and notice is one row in
-- bat_records (collection + id, JSON data). bat_meta holds counters (version, next registration number).
-- Row Level Security is ON with no policies, so the public/anon key can read or write NOTHING.
-- Only the backend, using the secret (service_role) key, can access these tables.

create table if not exists public.bat_records (
  collection text        not null,
  id         text        not null,
  pos        bigint      not null,
  data       jsonb       not null,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);
create index if not exists bat_records_pos_idx on public.bat_records (pos);

create table if not exists public.bat_meta (
  key   text  primary key,
  value jsonb not null
);

alter table public.bat_records enable row level security;
alter table public.bat_meta    enable row level security;

-- Newer Supabase projects don't grant new tables to API roles automatically. Only the backend's secret key
-- (service_role) gets access; anon/authenticated (the public key) get none.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.bat_records, public.bat_meta to service_role;
revoke all on public.bat_records, public.bat_meta from anon, authenticated;

-- Applies one action's changes atomically (one transaction): deletes, upserts and counters together.
create or replace function public.bat_apply(p_upserts jsonb, p_deletes jsonb, p_meta jsonb, p_reset boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_reset then
    delete from public.bat_records where true; -- Supabase requires a WHERE clause on DELETE
  end if;

  delete from public.bat_records r
  using jsonb_to_recordset(coalesce(p_deletes, '[]'::jsonb)) as d(collection text, id text)
  where r.collection = d.collection and r.id = d.id;

  insert into public.bat_records (collection, id, pos, data, updated_at)
  select u.collection, u.id, u.pos, u.data, now()
  from jsonb_to_recordset(coalesce(p_upserts, '[]'::jsonb)) as u(collection text, id text, pos bigint, data jsonb)
  on conflict (collection, id) do update set data = excluded.data, updated_at = now();

  insert into public.bat_meta (key, value)
  select m.key, m.value from jsonb_each(coalesce(p_meta, '{}'::jsonb)) as m(key, value)
  on conflict (key) do update set value = excluded.value;
end;
$$;

revoke all on function public.bat_apply(jsonb, jsonb, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.bat_apply(jsonb, jsonb, jsonb, boolean) to service_role;

-- Refresh the API schema cache so the new tables/function are visible immediately.
notify pgrst, 'reload schema';
