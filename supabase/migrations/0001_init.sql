-- Serwis app: database schema, roles and security
-- Run once in Supabase: Dashboard > SQL Editor > paste this whole file > Run.

-- gen_random_uuid() is built into Postgres 13+

-- ---------- types ----------
create type user_role as enum ('owner', 'manager', 'tech');
create type dept as enum ('mech', 'body', 'paint', 'elec');
create type job_status as enum ('new', 'work', 'done');
create type issue_status as enum ('open', 'accepted', 'rejected');
create type photo_kind as enum ('in', 'before', 'issue', 'after');
create type part_status as enum ('ordered', 'arrived', 'installed');
create type pay_method as enum ('card', 'cash', 'transfer');

-- ---------- people ----------
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null,
  username text not null unique,
  role user_role not null default 'tech',
  dept dept,
  lang text not null default 'pl' check (lang in ('pl', 'ru', 'uz')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function my_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and active
$$;

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('owner', 'manager') from profiles where id = auth.uid() and active), false)
$$;

create or replace function my_dept() returns dept
language sql stable security definer set search_path = public as $$
  select dept from profiles where id = auth.uid() and active
$$;

-- ---------- catalogs ----------
create table services (
  id uuid primary key default gen_random_uuid(),
  name_pl text not null,
  name_ru text not null,
  name_uz text not null,
  dept dept not null,
  active boolean not null default true,
  sort int not null default 0
);

-- prices live in separate tables so technicians can never read them
create table service_prices (
  service_id uuid primary key references services on delete cascade,
  price_net numeric(10, 2) not null default 0,
  vat_rate numeric(4, 2) not null default 23
);

create table parts_catalog (
  id uuid primary key default gen_random_uuid(),
  name_pl text not null,
  name_ru text not null,
  name_uz text not null,
  active boolean not null default true
);

create table parts_prices (
  part_id uuid primary key references parts_catalog on delete cascade,
  buy_net numeric(10, 2) not null default 0,
  sell_net numeric(10, 2) not null default 0,
  vat_rate numeric(4, 2) not null default 23
);

-- ---------- cars and work ----------
create table cars (
  id uuid primary key default gen_random_uuid(),
  make text not null,
  model text,
  color text,
  vin text,
  plate text not null,
  complaint text,
  mileage int,
  created_at timestamptz not null default now(),
  created_by uuid references profiles,
  closed_at timestamptz,
  pay_method pay_method,
  paid_gross numeric(10, 2)
);
create index cars_open_idx on cars (closed_at);

-- client contact data: staff only
create table car_clients (
  car_id uuid primary key references cars on delete cascade,
  name text,
  phone text
);

create table jobs (
  id uuid primary key default gen_random_uuid(),
  car_id uuid not null references cars on delete cascade,
  service_id uuid not null references services,
  dept dept not null,
  position int not null default 0,
  status job_status not null default 'new',
  assignee uuid references profiles,
  started_at timestamptz,
  finished_at timestamptz,
  minutes int,
  created_at timestamptz not null default now()
);
create index jobs_car_idx on jobs (car_id);
create index jobs_dept_idx on jobs (dept, status);

create table job_prices (
  job_id uuid primary key references jobs on delete cascade,
  price_net numeric(10, 2) not null default 0,
  vat_rate numeric(4, 2) not null default 23
);

create table car_parts (
  id uuid primary key default gen_random_uuid(),
  car_id uuid not null references cars on delete cascade,
  job_id uuid references jobs on delete set null,
  part_id uuid references parts_catalog,
  name text not null,
  qty numeric(10, 2) not null default 1,
  buy_net numeric(10, 2) not null default 0,
  sell_net numeric(10, 2) not null default 0,
  vat_rate numeric(4, 2) not null default 23,
  status part_status not null default 'ordered',
  added_by uuid references profiles,
  created_at timestamptz not null default now()
);
create index car_parts_car_idx on car_parts (car_id);

create table issues (
  id uuid primary key default gen_random_uuid(),
  car_id uuid not null references cars on delete cascade,
  job_id uuid references jobs on delete set null,
  note text,
  reported_by uuid references profiles,
  created_at timestamptz not null default now(),
  status issue_status not null default 'open',
  decided_by uuid references profiles,
  decided_at timestamptz
);
create index issues_car_idx on issues (car_id);

create table photos (
  id uuid primary key default gen_random_uuid(),
  car_id uuid not null references cars on delete cascade,
  job_id uuid references jobs on delete set null,
  issue_id uuid references issues on delete set null,
  kind photo_kind not null,
  path text not null,
  taken_by uuid references profiles default auth.uid(),
  created_at timestamptz not null default now()
);
create index photos_car_idx on photos (car_id);

-- fill job dept/position/price from the service automatically
create or replace function jobs_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select dept into new.dept from services where id = new.service_id;
  if new.position is null or new.position = 0 then
    select coalesce(max(position), 0) + 1 into new.position from jobs where car_id = new.car_id;
  end if;
  return new;
end $$;
create trigger jobs_bi before insert on jobs for each row execute function jobs_before_insert();

create or replace function jobs_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into job_prices (job_id, price_net, vat_rate)
  select new.id, coalesce(sp.price_net, 0), coalesce(sp.vat_rate, 23)
  from (select 1) x left join service_prices sp on sp.service_id = new.service_id
  on conflict (job_id) do nothing;
  return new;
end $$;
create trigger jobs_ai after insert on jobs for each row execute function jobs_after_insert();

-- ---------- visibility helpers ----------
-- a technician sees a car only while it has work for his division
create or replace function tech_can_see_car(p_car uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from jobs j where j.car_id = p_car and j.dept = my_dept())
$$;

-- a job is "ready" for its division when every earlier job of another division is done
create or replace function job_is_ready(p_job uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from jobs j, jobs me
    where me.id = p_job and j.car_id = me.car_id and j.position < me.position
      and j.dept <> me.dept and j.status <> 'done'
  )
$$;

-- ---------- row level security ----------
alter table profiles enable row level security;
alter table services enable row level security;
alter table service_prices enable row level security;
alter table parts_catalog enable row level security;
alter table parts_prices enable row level security;
alter table cars enable row level security;
alter table car_clients enable row level security;
alter table jobs enable row level security;
alter table job_prices enable row level security;
alter table car_parts enable row level security;
alter table issues enable row level security;
alter table photos enable row level security;

create policy profiles_read on profiles for select using (id = auth.uid() or is_staff());
create policy profiles_owner_write on profiles for update using (my_role() = 'owner');

create policy services_read on services for select using (auth.uid() is not null);
create policy services_write on services for all using (is_staff()) with check (is_staff());
create policy service_prices_staff on service_prices for all using (is_staff()) with check (is_staff());
create policy parts_catalog_read on parts_catalog for select using (auth.uid() is not null);
create policy parts_catalog_write on parts_catalog for all using (is_staff()) with check (is_staff());
create policy parts_prices_staff on parts_prices for all using (is_staff()) with check (is_staff());

create policy cars_read on cars for select using (is_staff() or tech_can_see_car(id));
create policy cars_write on cars for all using (is_staff()) with check (is_staff());
create policy car_clients_staff on car_clients for all using (is_staff()) with check (is_staff());

create policy jobs_read on jobs for select using (is_staff() or (dept = my_dept() or tech_can_see_car(car_id)));
create policy jobs_write on jobs for all using (is_staff()) with check (is_staff());
create policy job_prices_staff on job_prices for all using (is_staff()) with check (is_staff());
create policy car_parts_staff on car_parts for all using (is_staff()) with check (is_staff());

create policy issues_read on issues for select using (is_staff() or tech_can_see_car(car_id));
create policy issues_write on issues for all using (is_staff()) with check (is_staff());

create policy photos_read on photos for select using (is_staff() or tech_can_see_car(car_id));
create policy photos_insert on photos for insert
  with check (taken_by = auth.uid() and (is_staff() or tech_can_see_car(car_id)));
create policy photos_delete on photos for delete using (is_staff());

-- ---------- technician actions (the only way technicians change data) ----------
create or replace function tech_accept(p_job uuid) returns void
language plpgsql security definer set search_path = public as $$
declare j jobs;
begin
  select * into j from jobs where id = p_job for update;
  if j.id is null or j.dept <> my_dept() then raise exception 'not_your_job'; end if;
  if j.status <> 'new' then raise exception 'already_started'; end if;
  if j.assignee is not null and j.assignee <> auth.uid() then raise exception 'assigned_to_other'; end if;
  if not job_is_ready(p_job) then raise exception 'previous_division_not_done'; end if;
  update jobs set status = 'work', assignee = auth.uid(), started_at = now() where id = p_job;
end $$;

create or replace function tech_finish(p_job uuid, p_minutes int, p_parts uuid[] default '{}') returns void
language plpgsql security definer set search_path = public as $$
declare j jobs;
begin
  select * into j from jobs where id = p_job for update;
  if j.id is null or j.assignee is distinct from auth.uid() then raise exception 'not_your_job'; end if;
  if j.status <> 'work' then raise exception 'not_in_work'; end if;
  update jobs set status = 'done', finished_at = now(),
    minutes = greatest(1, coalesce(p_minutes, ceil(extract(epoch from now() - j.started_at) / 60)::int))
  where id = p_job;
  insert into car_parts (car_id, job_id, part_id, name, qty, buy_net, sell_net, vat_rate, status, added_by)
  select j.car_id, j.id, c.id, c.name_pl, 1, coalesce(pp.buy_net, 0), coalesce(pp.sell_net, 0),
         coalesce(pp.vat_rate, 23), 'installed', auth.uid()
  from unnest(coalesce(p_parts, '{}')) as x(pid)
  join parts_catalog c on c.id = x.pid
  left join parts_prices pp on pp.part_id = c.id;
end $$;

create or replace function tech_report_issue(p_job uuid, p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare j jobs; new_id uuid;
begin
  select * into j from jobs where id = p_job;
  if j.id is null or j.dept <> my_dept() then raise exception 'not_your_job'; end if;
  insert into issues (car_id, job_id, note, reported_by)
  values (j.car_id, j.id, nullif(trim(p_note), ''), auth.uid())
  returning id into new_id;
  return new_id;
end $$;

-- names of colleagues for the staff screens and the technician header
create or replace function set_my_lang(p_lang text) returns void
language sql security definer set search_path = public as $$
  update profiles set lang = p_lang where id = auth.uid() and p_lang in ('pl', 'ru', 'uz')
$$;

-- ---------- staff actions ----------
create or replace function car_totals(p_car uuid)
returns table (labour_net numeric, parts_net numeric, net numeric, vat numeric, gross numeric, parts_cost numeric)
language sql stable security definer set search_path = public as $$
  with l as (
    select coalesce(sum(jp.price_net), 0) n, coalesce(sum(jp.price_net * jp.vat_rate / 100), 0) v
    from jobs j join job_prices jp on jp.job_id = j.id where j.car_id = p_car
  ), p as (
    select coalesce(sum(sell_net * qty), 0) n, coalesce(sum(sell_net * qty * vat_rate / 100), 0) v,
           coalesce(sum(buy_net * qty), 0) c
    from car_parts where car_id = p_car
  )
  select l.n, p.n, l.n + p.n, round(l.v + p.v, 2), round(l.n + p.n + l.v + p.v, 2), p.c
  from l, p where is_staff()
$$;

create or replace function close_car(p_car uuid, p_method pay_method) returns numeric
language plpgsql security definer set search_path = public as $$
declare g numeric;
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  if exists (select 1 from jobs where car_id = p_car and status <> 'done') then raise exception 'jobs_not_done'; end if;
  if exists (select 1 from issues where car_id = p_car and status = 'open') then raise exception 'open_issues'; end if;
  select gross into g from car_totals(p_car);
  update cars set closed_at = now(), pay_method = p_method, paid_gross = g where id = p_car;
  return g;
end $$;

grant execute on function tech_accept, tech_finish, tech_report_issue, set_my_lang, car_totals, close_car,
  is_staff, my_role, my_dept, tech_can_see_car, job_is_ready to authenticated;

-- ---------- photo storage ----------
insert into storage.buckets (id, name, public) values ('photos', 'photos', false)
on conflict (id) do nothing;

create policy photos_bucket_read on storage.objects for select
  using (bucket_id = 'photos' and (is_staff() or tech_can_see_car(((storage.foldername(name))[1])::uuid)));
create policy photos_bucket_insert on storage.objects for insert
  with check (bucket_id = 'photos' and (is_staff() or tech_can_see_car(((storage.foldername(name))[1])::uuid)));
create policy photos_bucket_delete on storage.objects for delete
  using (bucket_id = 'photos' and is_staff());

-- ---------- starting price list (edit later in the owner panel) ----------
with s(name_pl, name_ru, name_uz, d, price, sort) as (values
  ('Wymiana oleju i filtrów', 'Замена масла и фильтров', 'Moy va filtrlarni almashtirish', 'mech', 250, 1),
  ('Wymiana klocków hamulcowych', 'Замена тормозных колодок', 'Tormoz kolodkalarini almashtirish', 'mech', 300, 2),
  ('Wymiana sprzęgła', 'Замена сцепления', 'Ilashish muftasini almashtirish', 'mech', 1400, 3),
  ('Diagnostyka skrzyni biegów', 'Диагностика КПП', 'Uzatmalar qutisi diagnostikasi', 'mech', 350, 4),
  ('Diagnostyka silnika', 'Диагностика двигателя', 'Dvigatel diagnostikasi', 'mech', 200, 5),
  ('Wymiana zderzaka', 'Замена бампера', 'Bamperni almashtirish', 'body', 900, 10),
  ('Naprawa blacharska', 'Кузовной ремонт', 'Kuzovni tuzatish', 'body', 800, 11),
  ('Lakierowanie elementu', 'Покраска элемента', 'Detalni bo‘yash', 'paint', 1200, 20),
  ('Polerowanie', 'Полировка', 'Polirovka', 'paint', 600, 21),
  ('Powłoka ceramiczna', 'Керамическое покрытие', 'Keramika qoplama', 'paint', 1800, 22),
  ('Diagnostyka elektryki', 'Диагностика электрики', 'Elektrika diagnostikasi', 'elec', 250, 30),
  ('Wymiana czujnika parkowania', 'Замена датчика парковки', 'Parkovka datchigini almashtirish', 'elec', 300, 31),
  ('Wymiana akumulatora', 'Замена аккумулятора', 'Akkumulyatorni almashtirish', 'elec', 150, 32)
), ins as (
  insert into services (name_pl, name_ru, name_uz, dept, sort)
  select name_pl, name_ru, name_uz, d::dept, sort from s returning id, name_pl
)
insert into service_prices (service_id, price_net)
select ins.id, s.price from ins join s using (name_pl);

with p(name_pl, name_ru, name_uz, buy, sell) as (values
  ('Olej 5W30 5L', 'Масло 5W30 5л', 'Moy 5W30 5L', 180, 260),
  ('Filtr oleju', 'Масляный фильтр', 'Moy filtri', 35, 60),
  ('Filtr powietrza', 'Воздушный фильтр', 'Havo filtri', 45, 75),
  ('Klocki hamulcowe', 'Тормозные колодки', 'Tormoz kolodkalari', 220, 320),
  ('Tarcze hamulcowe', 'Тормозные диски', 'Tormoz disklari', 380, 520),
  ('Czujnik parkowania', 'Датчик парковки', 'Parkovka datchigi', 140, 210),
  ('Lakier + podkład', 'Краска + грунт', 'Bo‘yoq + grunt', 320, 450),
  ('Akumulator 70Ah', 'Аккумулятор 70Ач', 'Akkumulyator 70Ah', 390, 520),
  ('Żarówka H7', 'Лампа H7', 'H7 lampochka', 25, 45)
), ins as (
  insert into parts_catalog (name_pl, name_ru, name_uz)
  select name_pl, name_ru, name_uz from p returning id, name_pl
)
insert into parts_prices (part_id, buy_net, sell_net)
select ins.id, p.buy, p.sell from ins join p using (name_pl);

-- ---------- API access (new Supabase projects may not grant this automatically) ----------
-- row level security above still decides what each person can see
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;
