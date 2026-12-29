-- Parts: index (part number), brand, order in the list, look-up from earlier parts.
-- Online booking from the client website, client "bot" status check.
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run again.

-- ---------- parts ----------
alter table car_parts add column if not exists part_no text;
alter table car_parts add column if not exists brand text;
alter table car_parts add column if not exists pos double precision;
update car_parts set pos = extract(epoch from created_at) where pos is null;
alter table car_parts alter column pos set default extract(epoch from clock_timestamp());
create index if not exists car_parts_no_idx on car_parts (upper(regexp_replace(part_no, '[^0-9A-Za-z]', '', 'g')));

-- the last time this index was used: name, brand, supplier, purchase price
create or replace function part_lookup(p_no text) returns table (name text, brand text, supplier text, buy_net numeric, vat_rate numeric, sell_net numeric)
language sql stable security definer set search_path = public as $$
  select p.name, p.brand, p.supplier, p.buy_net, p.vat_rate, p.sell_net from car_parts p
  where is_staff() and nullif(regexp_replace(p_no, '[^0-9A-Za-z]', '', 'g'), '') is not null
    and upper(regexp_replace(p.part_no, '[^0-9A-Za-z]', '', 'g')) = upper(regexp_replace(p_no, '[^0-9A-Za-z]', '', 'g'))
    and coalesce(p.name, '') <> ''
  order by (p.buy_net > 0) desc, p.created_at desc limit 1
$$;

-- every index used so far, for suggestions while typing
create or replace function part_numbers() returns table (part_no text, name text)
language sql stable security definer set search_path = public as $$
  select distinct on (upper(regexp_replace(part_no, '[^0-9A-Za-z]', '', 'g'))) part_no, name
  from car_parts where is_staff() and coalesce(part_no, '') <> '' and coalesce(name, '') <> ''
  order by upper(regexp_replace(part_no, '[^0-9A-Za-z]', '', 'g')), created_at desc
  limit 3000
$$;

-- ---------- booking settings (one row) ----------
create table if not exists booking_settings (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default true,
  slot_min int not null default 60 check (slot_min between 15 and 480),
  per_slot int not null default 2 check (per_slot between 1 and 50),
  days_ahead int not null default 30 check (days_ahead between 1 and 180),
  -- weekday 0 = Sunday … 6 = Saturday: ["08:00","18:00"] or null when closed
  hours jsonb not null default '{"0":null,"1":["08:00","18:00"],"2":["08:00","18:00"],"3":["08:00","18:00"],"4":["08:00","18:00"],"5":["08:00","18:00"],"6":["09:00","14:00"]}',
  name text default 'Rawon Serwis',
  address text,
  phone text,
  note text,
  updated_at timestamptz default now()
);
insert into booking_settings (id) values (1) on conflict do nothing;
alter table booking_settings enable row level security;
drop policy if exists booking_settings_read on booking_settings;
create policy booking_settings_read on booking_settings for select using (is_staff());
drop policy if exists booking_settings_edit on booking_settings;
create policy booking_settings_edit on booking_settings for update using (my_role() = 'owner');

do $$ begin
  create type booking_status as enum ('new', 'approved', 'declined', 'cancelled', 'arrived');
exception when duplicate_object then null; end $$;

create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  slot timestamptz not null,
  status booking_status not null default 'new',
  name text not null,
  phone text not null,
  make text,
  model text,
  plate text,
  description text,
  lang text default 'pl',
  answer text,                       -- message from the workshop shown to the client
  decided_by uuid references profiles,
  decided_at timestamptz,
  car_id uuid references cars on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists bookings_slot_idx on bookings (slot);
alter table bookings enable row level security;
drop policy if exists bookings_staff on bookings;
create policy bookings_staff on bookings for select using (is_staff());
drop policy if exists bookings_staff_upd on bookings;
create policy bookings_staff_upd on bookings for update using (is_staff());

create or replace function digits(t text) returns text language sql immutable as $$
  select right(regexp_replace(coalesce(t, ''), '\D', '', 'g'), 9)
$$;

-- ---------- public (client website) ----------
create or replace function booking_info() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('enabled', enabled, 'slot_min', slot_min, 'days_ahead', days_ahead, 'hours', hours,
    'name', name, 'address', address, 'phone', phone, 'note', note)
  from booking_settings where id = 1
$$;

create or replace function booking_slots(p_day date) returns table (slot timestamptz, free int)
language plpgsql stable security definer set search_path = public as $$
declare s booking_settings; h jsonb; t timestamp; t_end timestamp; taken int;
begin
  select * into s from booking_settings where id = 1;
  if not s.enabled or p_day < (now() at time zone 'Europe/Warsaw')::date or p_day > (now() at time zone 'Europe/Warsaw')::date + s.days_ahead then return; end if;
  h := s.hours -> extract(dow from p_day)::int::text;
  if h is null or jsonb_typeof(h) <> 'array' then return; end if;
  t := p_day + (h ->> 0)::time;
  t_end := p_day + (h ->> 1)::time;
  while t + make_interval(mins => s.slot_min) <= t_end loop
    slot := t at time zone 'Europe/Warsaw';
    if slot > now() + interval '1 hour' then
      select count(*) into taken from bookings b where b.slot = booking_slots.slot and b.status in ('new', 'approved');
      free := s.per_slot - taken;
      if free > 0 then return next; end if;
    end if;
    t := t + make_interval(mins => s.slot_min);
  end loop;
end $$;

create or replace function create_booking(p_slot timestamptz, p_name text, p_phone text, p_make text, p_model text,
  p_plate text, p_description text, p_lang text default 'pl') returns json
language plpgsql volatile security definer set search_path = public as $$
declare c text; ok boolean;
begin
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'need_name'; end if;
  if length(digits(p_phone)) < 9 then raise exception 'need_phone'; end if;
  if length(trim(coalesce(p_make, ''))) < 2 then raise exception 'need_car'; end if;
  select exists (select 1 from booking_slots((p_slot at time zone 'Europe/Warsaw')::date) s where s.slot = p_slot) into ok;
  if not ok then raise exception 'slot_taken'; end if;
  if (select count(*) from bookings where digits(phone) = digits(p_phone) and status in ('new', 'approved') and slot > now()) >= 3 then
    raise exception 'too_many';
  end if;
  loop
    c := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from bookings where code = c);
  end loop;
  insert into bookings (code, slot, name, phone, make, model, plate, description, lang)
  values (c, p_slot, left(trim(p_name), 80), left(trim(p_phone), 30), left(trim(p_make), 40), left(trim(coalesce(p_model, '')), 40),
          upper(left(trim(coalesce(p_plate, '')), 12)), left(trim(coalesce(p_description, '')), 1000), coalesce(p_lang, 'pl'));
  return json_build_object('code', c, 'slot', p_slot);
end $$;

create or replace function booking_check(p_code text, p_phone text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('code', code, 'slot', slot, 'status', status, 'answer', answer, 'make', make, 'model', model)
  from bookings where code = upper(trim(p_code)) and digits(phone) = digits(p_phone) and length(digits(p_phone)) >= 9
$$;

create or replace function booking_cancel(p_code text, p_phone text) returns void
language sql volatile security definer set search_path = public as $$
  update bookings set status = 'cancelled'
  where code = upper(trim(p_code)) and digits(phone) = digits(p_phone) and length(digits(p_phone)) >= 9
    and status in ('new', 'approved') and slot > now()
$$;

-- what a client may see about his car: plate + the phone given at intake
create or replace function car_status(p_plate text, p_phone text) returns json
language sql stable security definer set search_path = public as $$
  with c as (
    select cars.* from cars join car_clients cc on cc.car_id = cars.id
    where length(digits(p_phone)) >= 9 and digits(cc.phone) = digits(p_phone)
      and upper(regexp_replace(coalesce(cars.plate, ''), '[^0-9A-Za-z]', '', 'g')) = upper(regexp_replace(coalesce(p_plate, ''), '[^0-9A-Za-z]', '', 'g'))
      and length(regexp_replace(coalesce(p_plate, ''), '[^0-9A-Za-z]', '', 'g')) >= 4
      and (cars.closed_at is null or cars.closed_at > now() - interval '3 days')
    order by cars.created_at desc limit 1
  )
  select json_build_object(
    'make', c.make, 'model', c.model, 'plate', c.plate, 'since', c.created_at, 'closed_at', c.closed_at,
    'open_issue', exists (select 1 from issues i where i.car_id = c.id and i.status = 'open'),
    'jobs', coalesce((select json_agg(json_build_object('dept', j.dept, 'status', j.status, 'waiting', j.waiting_since is not null,
        'title', coalesce(nullif(j.title, ''), s.name_pl), 'title_ru', coalesce(nullif(j.title, ''), s.name_ru)) order by j.position)
      from jobs j left join services s on s.id = j.service_id where j.car_id = c.id), '[]'),
    'parts', coalesce((select json_agg(json_build_object('name', p.name, 'status', p.status) order by p.pos)
      from car_parts p where p.car_id = c.id and coalesce(p.name, '') <> ''), '[]'))
  from c
$$;

grant select, update on booking_settings, bookings to authenticated;
grant all on booking_settings, bookings to service_role;
revoke execute on function part_lookup, part_numbers from public, anon;
grant execute on function part_lookup, part_numbers to authenticated;
grant execute on function booking_info, booking_slots, create_booking, booking_check, booking_cancel, car_status, digits to anon, authenticated;
