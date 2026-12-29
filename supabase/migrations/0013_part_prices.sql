-- Part prices by supplier: saved answers from supplier APIs (Inter Cars) and the last price paid at each supplier.
-- Run once in Supabase after 0012: SQL Editor > New query > paste > Run. Safe to run again.
create table if not exists part_prices (
  supplier text not null,
  no_key text not null,            -- the index that was searched, letters and digits only
  offers jsonb not null default '[]',
  fetched_at timestamptz not null default now(),
  primary key (supplier, no_key)
);
alter table part_prices enable row level security;
drop policy if exists part_prices_staff on part_prices;
create policy part_prices_staff on part_prices for select using (is_staff());
grant select on part_prices to authenticated;
grant all on part_prices to service_role;   -- written only by the server

-- last price paid for this index at each supplier
create or replace function part_history(p_no text)
returns table (supplier text, name text, brand text, buy_net numeric, vat_rate numeric, bought_at timestamptz)
language sql stable security definer set search_path = public as $$
  select distinct on (lower(trim(p.supplier))) trim(p.supplier), p.name, p.brand, p.buy_net, p.vat_rate, p.created_at
  from car_parts p
  where is_staff() and nullif(regexp_replace(p_no, '[^0-9A-Za-z]', '', 'g'), '') is not null
    and upper(regexp_replace(p.part_no, '[^0-9A-Za-z]', '', 'g')) = upper(regexp_replace(p_no, '[^0-9A-Za-z]', '', 'g'))
    and coalesce(trim(p.supplier), '') <> '' and p.buy_net > 0
  order by lower(trim(p.supplier)), p.created_at desc
$$;
revoke execute on function part_history from public, anon;
grant execute on function part_history to authenticated;
