-- All database updates after 0001_init.sql, in one go. Safe to run more than once.

-- Plate number becomes optional at car intake.
alter table cars alter column plate drop not null;

-- Every repair is different: jobs get a free-text description and a price typed by hand,
-- parts are typed in each time with their supplier. The service list stays only as suggestions.

alter table jobs alter column service_id drop not null;
alter table jobs add column if not exists title text;
update jobs j set title = s.name_pl from services s where s.id = j.service_id and j.title is null;

alter table car_parts add column if not exists supplier text;

-- division comes from the form; a suggestion from the list never sets a price
create or replace function jobs_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.dept is null and new.service_id is not null then
    select dept into new.dept from services where id = new.service_id;
  end if;
  if new.position is null or new.position = 0 then
    select coalesce(max(position), 0) + 1 into new.position from jobs where car_id = new.car_id;
  end if;
  return new;
end $$;

create or replace function jobs_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into job_prices (job_id, price_net, vat_rate) values (new.id, 0, 23)
  on conflict (job_id) do nothing;
  return new;
end $$;

-- technicians no longer pick parts from a catalog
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
end $$;

-- Parts can be written down at intake before they are ordered and priced.
alter type part_status add value if not exists 'needed' before 'ordered';

-- API access for the app (safe to repeat)
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;

-- Service catalog, parts visible to technicians, "waiting for parts", worker shares and payouts.
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run again.

-- ---------- waiting for parts ----------
alter table jobs add column if not exists waiting_since timestamptz;
alter table jobs add column if not exists waited_min int not null default 0;

create or replace function tech_wait(p_job uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare j jobs;
begin
  select * into j from jobs where id = p_job for update;
  if j.id is null or my_dept() is null or j.assignee is distinct from auth.uid() then raise exception 'not_your_job'; end if;
  if j.status <> 'work' then raise exception 'not_in_work'; end if;
  if p_on and j.waiting_since is null then
    update jobs set waiting_since = now() where id = p_job;
  elsif not p_on and j.waiting_since is not null then
    update jobs set waited_min = waited_min + floor(extract(epoch from now() - j.waiting_since) / 60)::int,
      waiting_since = null where id = p_job;
  end if;
end $$;

-- ---------- parts for technicians: names and statuses, never prices or suppliers ----------
create or replace function tech_parts(p_cars uuid[])
returns table (id uuid, car_id uuid, name text, qty numeric, status part_status, mine boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.car_id, p.name, p.qty, p.status, coalesce(p.added_by = auth.uid(), false), p.created_at
  from car_parts p
  where p.car_id = any (p_cars) and (is_staff() or tech_can_see_car(p.car_id))
  order by p.created_at
$$;

-- p_items: [{"name": "...", "qty": 1}, ...]
create or replace function tech_request_parts(p_job uuid, p_items jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare j jobs; n int;
begin
  select * into j from jobs where id = p_job;
  if j.id is null or my_dept() is null or j.dept is distinct from my_dept() then raise exception 'not_your_job'; end if;
  if exists (select 1 from cars where id = j.car_id and closed_at is not null) then raise exception 'car_closed'; end if;
  insert into car_parts (car_id, job_id, name, qty, status, added_by)
  select j.car_id, j.id, left(trim(x ->> 'name'), 200), greatest(1, coalesce((x ->> 'qty')::numeric, 1)), 'needed', auth.uid()
  from jsonb_array_elements(p_items) x
  where trim(coalesce(x ->> 'name', '')) <> '';
  get diagnostics n = row_count;
  if n = 0 then raise exception 'no_parts'; end if;
  return n;
end $$;

-- ---------- worker shares (owner only) ----------
create table if not exists worker_shares (
  user_id uuid primary key references profiles on delete cascade,
  pct numeric(5, 2) not null check (pct between 0 and 100),
  updated_at timestamptz not null default now()
);

create table if not exists payouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles,
  period_from timestamptz not null,
  period_to timestamptz not null,
  amount numeric(10, 2) not null,
  jobs_count int not null,
  paid_at timestamptz not null default now(),
  paid_by uuid references profiles
);

-- the share is remembered per finished job, so a later change of % never rewrites the past.
-- pct is null while the owner has not set a share for this person yet
create table if not exists job_shares (
  job_id uuid primary key references jobs on delete cascade,
  user_id uuid not null references profiles,
  pct numeric(5, 2),
  amount numeric(10, 2),
  payout_id uuid references payouts
);
create index if not exists job_shares_user_idx on job_shares (user_id, payout_id);

alter table worker_shares enable row level security;
alter table payouts enable row level security;
alter table job_shares enable row level security;
drop policy if exists worker_shares_owner on worker_shares;
create policy worker_shares_owner on worker_shares for select using (my_role() = 'owner');
drop policy if exists payouts_owner on payouts;
create policy payouts_owner on payouts for select using (my_role() = 'owner');
drop policy if exists job_shares_owner on job_shares;
create policy job_shares_owner on job_shares for select using (my_role() = 'owner');

create or replace function jobs_remember_share() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status <> 'done' and new.assignee is not null then
    insert into job_shares (job_id, user_id, pct)
    values (new.id, new.assignee, (select pct from worker_shares where user_id = new.assignee))
    on conflict (job_id) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists jobs_share on jobs;
create trigger jobs_share after update on jobs for each row execute function jobs_remember_share();

-- jobs finished before this update
insert into job_shares (job_id, user_id)
select id, assignee from jobs where status = 'done' and assignee is not null
on conflict (job_id) do nothing;

create or replace function set_worker_share(p_user uuid, p_pct numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if my_role() is distinct from 'owner' then raise exception 'forbidden'; end if;
  if p_pct is null or p_pct < 0 or p_pct > 100 then raise exception 'bad_pct'; end if;
  insert into worker_shares (user_id, pct) values (p_user, p_pct)
  on conflict (user_id) do update set pct = excluded.pct, updated_at = now();
  -- first time only: jobs finished while no share was set
  update job_shares set pct = p_pct where user_id = p_user and pct is null and payout_id is null;
end $$;

-- marks everything unpaid from cars handed over in the period as paid; returns the amount
create or replace function pay_worker(p_user uuid, p_from timestamptz, p_to timestamptz) returns numeric
language plpgsql security definer set search_path = public as $$
declare pid uuid; s numeric; n int;
begin
  if my_role() is distinct from 'owner' then raise exception 'forbidden'; end if;
  insert into payouts (user_id, period_from, period_to, amount, jobs_count, paid_by)
  values (p_user, p_from, p_to, 0, 0, auth.uid()) returning id into pid;
  update job_shares js set payout_id = pid, amount = round(coalesce(jp.price_net, 0) * js.pct / 100, 2)
  from jobs j join cars c on c.id = j.car_id left join job_prices jp on jp.job_id = j.id
  where j.id = js.job_id and js.user_id = p_user and js.payout_id is null and js.pct is not null
    and c.closed_at >= p_from and c.closed_at < p_to;
  select coalesce(sum(amount), 0), count(*) into s, n from job_shares where payout_id = pid;
  if n = 0 then raise exception 'nothing_to_pay'; end if;
  update payouts set amount = s, jobs_count = n where id = pid;
  return s;
end $$;

-- ---------- technician actions: also refuse blocked or signed-out people ----------
create or replace function tech_accept(p_job uuid) returns void
language plpgsql security definer set search_path = public as $$
declare j jobs;
begin
  select * into j from jobs where id = p_job for update;
  if j.id is null or my_dept() is null or j.dept is distinct from my_dept() then raise exception 'not_your_job'; end if;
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
  if j.id is null or my_dept() is null or j.assignee is distinct from auth.uid() then raise exception 'not_your_job'; end if;
  if j.status <> 'work' then raise exception 'not_in_work'; end if;
  update jobs set status = 'done', finished_at = now(), waiting_since = null,
    minutes = greatest(1, coalesce(p_minutes, ceil(extract(epoch from now() - j.started_at) / 60)::int - j.waited_min))
  where id = p_job;
end $$;

create or replace function tech_report_issue(p_job uuid, p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare j jobs; new_id uuid;
begin
  select * into j from jobs where id = p_job;
  if j.id is null or my_dept() is null or j.dept is distinct from my_dept() then raise exception 'not_your_job'; end if;
  insert into issues (car_id, job_id, note, reported_by)
  values (j.car_id, j.id, nullif(trim(p_note), ''), auth.uid())
  returning id into new_id;
  return new_id;
end $$;

-- ---------- catalog of common services (names only, no prices) ----------
insert into services (name_pl, name_ru, name_uz, dept, sort)
select v.pl, v.ru, v.uz, v.d::dept, v.s from (values
  ('Diagnostyka ogólna', 'Общая диагностика', 'Umumiy diagnostika', 'mech', 0),
  ('Diagnostyka zawieszenia', 'Диагностика подвески', 'Podveska diagnostikasi', 'mech', 0),
  ('Wymiana tarcz hamulcowych', 'Замена тормозных дисков', 'Tormoz disklarini almashtirish', 'mech', 2),
  ('Wymiana płynu hamulcowego', 'Замена тормозной жидкости', 'Tormoz suyuqligini almashtirish', 'mech', 2),
  ('Wymiana łańcucha rozrządu', 'Замена цепи ГРМ', 'Motor zanjirini (GRM) almashtirish', 'mech', 6),
  ('Wymiana paska rozrządu', 'Замена ремня ГРМ', 'GRM remenini almashtirish', 'mech', 6),
  ('Wymiana skrzyni biegów', 'Замена коробки передач', 'Uzatmalar qutisini almashtirish', 'mech', 6),
  ('Wymiana oleju w skrzyni biegów', 'Замена масла в коробке', 'Karobka moyini almashtirish', 'mech', 6),
  ('Remont silnika', 'Ремонт двигателя', 'Dvigatelni ta’mirlash', 'mech', 6),
  ('Wymiana uszczelki pod głowicą', 'Замена прокладки ГБЦ', 'Golovka prokladkasini almashtirish', 'mech', 7),
  ('Wymiana amortyzatorów', 'Замена амортизаторов', 'Amortizatorlarni almashtirish', 'mech', 7),
  ('Wymiana wahaczy', 'Замена рычагов подвески', 'Podveska richaglarini almashtirish', 'mech', 7),
  ('Wymiana łożyska koła', 'Замена ступичного подшипника', 'G‘ildirak podshipnigini almashtirish', 'mech', 7),
  ('Wymiana świec zapłonowych', 'Замена свечей зажигания', 'Svechalarni almashtirish', 'mech', 8),
  ('Wymiana pompy wody', 'Замена помпы', 'Suv nasosini almashtirish', 'mech', 8),
  ('Wymiana chłodnicy', 'Замена радиатора', 'Radiatorni almashtirish', 'mech', 8),
  ('Naprawa układu wydechowego', 'Ремонт выхлопной системы', 'Glushitelni ta’mirlash', 'mech', 9),
  ('Wymiana opon', 'Замена шин', 'Shinalarni almashtirish', 'mech', 9),
  ('Naprawa zderzaka', 'Ремонт бампера', 'Bamperni ta’mirlash', 'body', 10),
  ('Wymiana błotnika', 'Замена крыла', 'Qanotni almashtirish', 'body', 12),
  ('Wymiana drzwi', 'Замена двери', 'Eshikni almashtirish', 'body', 12),
  ('Wymiana maski', 'Замена капота', 'Kapotni almashtirish', 'body', 12),
  ('Wymiana lampy', 'Замена фары', 'Farani almashtirish', 'body', 13),
  ('Lakierowanie całego auta', 'Полная покраска авто', 'Mashinani to‘liq bo‘yash', 'paint', 20),
  ('Usuwanie rys', 'Удаление царапин', 'Tirnalishlarni yo‘qotish', 'paint', 23),
  ('Wymiana alternatora', 'Замена генератора', 'Generatorni almashtirish', 'elec', 33),
  ('Wymiana rozrusznika', 'Замена стартера', 'Starterni almashtirish', 'elec', 33),
  ('Wymiana żarówek', 'Замена лампочек', 'Lampochkalarni almashtirish', 'elec', 34),
  ('Serwis klimatyzacji', 'Обслуживание кондиционера', 'Konditsionerga xizmat ko‘rsatish', 'elec', 34),
  ('Naprawa instalacji elektrycznej', 'Ремонт проводки', 'Elektr simlarini ta’mirlash', 'elec', 35)
) as v (pl, ru, uz, d, s)
where not exists (select 1 from services s where s.name_pl = v.pl);

-- ---------- access ----------
grant select on worker_shares, payouts, job_shares to authenticated;
grant all on worker_shares, payouts, job_shares to service_role;
revoke execute on function tech_wait, tech_parts, tech_request_parts, set_worker_share, pay_worker,
  tech_accept, tech_finish, tech_report_issue, close_car, car_totals, set_my_lang from public, anon;
grant execute on function tech_wait, tech_parts, tech_request_parts, set_worker_share, pay_worker,
  tech_accept, tech_finish, tech_report_issue, close_car, car_totals, set_my_lang to authenticated, service_role;

-- A job added later goes right after the last job of its own division, not at the end of the car's route.
-- Example: the mechanic finds worn brake pads after diagnostics; the new job stays with Mechanika
-- and does not wait for body work and painting. Run once in Supabase: SQL Editor > New query > paste > Run.
create or replace function jobs_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare last_of_dept int;
begin
  if new.dept is null and new.service_id is not null then
    select dept into new.dept from services where id = new.service_id;
  end if;
  if new.position is null or new.position = 0 then
    select max(position) into last_of_dept from jobs where car_id = new.car_id and dept = new.dept;
    if last_of_dept is null then
      select coalesce(max(position), 0) + 1 into new.position from jobs where car_id = new.car_id;
    else
      new.position := last_of_dept + 1;
      update jobs set position = position + 1 where car_id = new.car_id and position >= new.position;
    end if;
  end if;
  return new;
end $$;

-- A car that is already handed over cannot be handed over again (double click, two managers at once):
-- before this, the second time overwrote the payment method and the date in the reports.
create or replace function close_car(p_car uuid, p_method pay_method) returns numeric
language plpgsql security definer set search_path = public as $$
declare g numeric;
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  perform 1 from cars where id = p_car for update;
  if exists (select 1 from cars where id = p_car and closed_at is not null) then raise exception 'already_closed'; end if;
  if exists (select 1 from jobs where car_id = p_car and status <> 'done') then raise exception 'jobs_not_done'; end if;
  if exists (select 1 from issues where car_id = p_car and status = 'open') then raise exception 'open_issues'; end if;
  select gross into g from car_totals(p_car);
  update cars set closed_at = now(), pay_method = p_method, paid_gross = g where id = p_car;
  return g;
end $$;

-- After hand-over the prices, parts and jobs of that car are locked, so reports and payouts
-- cannot change afterwards. Only the owner can still correct a mistake.
create or replace function lock_closed_car() returns trigger
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if tg_table_name = 'job_prices' then
    select car_id into cid from jobs where id = coalesce(new.job_id, old.job_id);
  else
    cid := coalesce(new.car_id, old.car_id);
  end if;
  if auth.uid() is not null and my_role() is distinct from 'owner'
     and exists (select 1 from cars where id = cid and closed_at is not null) then
    raise exception 'car_closed';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists lock_closed on job_prices;
create trigger lock_closed before insert or update or delete on job_prices for each row execute function lock_closed_car();
drop trigger if exists lock_closed on car_parts;
create trigger lock_closed before insert or update or delete on car_parts for each row execute function lock_closed_car();
drop trigger if exists lock_closed on jobs;
create trigger lock_closed before insert or update or delete on jobs for each row execute function lock_closed_car();
-- Work time is counted by the app, not typed by the technician:
-- from "Qabul qildim" to "Tugatdim", minus every "Kutmoqdaman" pause (also one still open at finish).
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run again.
create or replace function tech_finish(p_job uuid, p_minutes int default null, p_parts uuid[] default '{}') returns void
language plpgsql security definer set search_path = public as $$
declare j jobs; waited int;
begin
  select * into j from jobs where id = p_job for update;
  if j.id is null or my_dept() is null or j.assignee is distinct from auth.uid() then raise exception 'not_your_job'; end if;
  if j.status <> 'work' then raise exception 'not_in_work'; end if;
  waited := j.waited_min + coalesce(floor(extract(epoch from now() - j.waiting_since) / 60)::int, 0);
  update jobs set status = 'done', finished_at = now(), waiting_since = null, waited_min = waited,
    minutes = greatest(1, round(extract(epoch from now() - j.started_at) / 60)::int - waited)
  where id = p_job;
end $$;

grant execute on function tech_finish(uuid, int, uuid[]) to authenticated;

-- Tyre division: run 0008_tires_step1.sql, then 0009_tires_step2.sql (Postgres needs them as two separate runs).

-- Money: client deposits, refunds (reklamacja), operating expenses, salary balance with partial payments.
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run again.

-- ---------- client payments: deposit, final payment, return of overpaid deposit, refund ----------
do $$ begin
  create type pay_kind as enum ('deposit', 'payment', 'overpay_return', 'refund');
exception when duplicate_object then null; end $$;

create table if not exists car_payments (
  id uuid primary key default gen_random_uuid(),
  car_id uuid not null references cars on delete cascade,
  kind pay_kind not null,
  amount numeric(10, 2) not null check (amount > 0),   -- gross, always positive; kind says the direction
  amount_net numeric(10, 2),                           -- refunds: net part, for profit
  method pay_method not null,
  note text,
  deduct_share boolean not null default false,         -- refunds: taken from the technicians' share
  created_at timestamptz not null default now(),
  created_by uuid references profiles
);
create index if not exists car_payments_car_idx on car_payments (car_id);
create index if not exists car_payments_time_idx on car_payments (created_at);
alter table car_payments enable row level security;
drop policy if exists car_payments_staff on car_payments;
create policy car_payments_staff on car_payments for select using (is_staff());

-- deductions from a technician's earnings (refunds); negative amounts
create table if not exists worker_adjustments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles,
  car_id uuid references cars on delete set null,
  payment_id uuid references car_payments on delete cascade,
  amount numeric(10, 2) not null,
  reason text,
  created_at timestamptz not null default now(),
  created_by uuid references profiles
);
alter table worker_adjustments enable row level security;
drop policy if exists worker_adjustments_owner on worker_adjustments;
create policy worker_adjustments_owner on worker_adjustments for select using (my_role() = 'owner');

-- deposit (open car) or refund (handed-over car)
create or replace function add_car_payment(p_car uuid, p_kind pay_kind, p_amount numeric, p_method pay_method,
  p_note text default null, p_deduct boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare c cars; pid uuid; t record; f numeric; refunded numeric;
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'bad_amount'; end if;
  select * into c from cars where id = p_car for update;
  if c.id is null then raise exception 'no_car'; end if;
  if p_kind = 'deposit' then
    if c.closed_at is not null then raise exception 'car_closed'; end if;
    insert into car_payments (car_id, kind, amount, method, note, created_by)
    values (p_car, 'deposit', round(p_amount, 2), p_method, nullif(trim(p_note), ''), auth.uid()) returning id into pid;
  elsif p_kind = 'refund' then
    if c.closed_at is null then raise exception 'car_open'; end if;
    if nullif(trim(p_note), '') is null then raise exception 'need_reason'; end if;
    select coalesce(sum(amount), 0) into refunded from car_payments where car_id = p_car and kind = 'refund';
    if refunded + p_amount > coalesce(c.paid_gross, 0) then raise exception 'refund_too_big'; end if;
    select * into t from car_totals(p_car);
    f := case when t.gross > 0 then p_amount / t.gross else 0 end;
    insert into car_payments (car_id, kind, amount, amount_net, method, note, deduct_share, created_by)
    values (p_car, 'refund', round(p_amount, 2), round(t.net * f, 2), p_method, trim(p_note), coalesce(p_deduct, false), auth.uid())
    returning id into pid;
    if p_deduct then
      -- each technician loses his % of the refunded part of the bill
      insert into worker_adjustments (user_id, car_id, payment_id, amount, reason, created_by)
      select js.user_id, p_car, pid, -round(sum(coalesce(jp.price_net, 0) * js.pct / 100) * f, 2), trim(p_note), auth.uid()
      from jobs j join job_shares js on js.job_id = j.id left join job_prices jp on jp.job_id = j.id
      where j.car_id = p_car and js.pct is not null
      group by js.user_id
      having round(sum(coalesce(jp.price_net, 0) * js.pct / 100) * f, 2) > 0;
    end if;
  else
    raise exception 'bad_kind';
  end if;
  return pid;
end $$;

-- mistakes: the manager can remove a deposit of an open car, the owner any entry
create or replace function delete_car_payment(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p car_payments; c cars;
begin
  select * into p from car_payments where id = p_id;
  if p.id is null then raise exception 'not_found'; end if;
  select * into c from cars where id = p.car_id;
  if my_role() = 'owner' then null;
  elsif is_staff() and p.kind = 'deposit' and c.closed_at is null then null;
  else raise exception 'forbidden'; end if;
  delete from car_payments where id = p_id;
end $$;

-- hand-over: pays the rest after deposits, or gives back what was paid too much
create or replace function close_car(p_car uuid, p_method pay_method) returns numeric
language plpgsql security definer set search_path = public as $$
declare g numeric; dep numeric;
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  perform 1 from cars where id = p_car for update;
  if exists (select 1 from cars where id = p_car and closed_at is not null) then raise exception 'already_closed'; end if;
  if exists (select 1 from jobs where car_id = p_car and status <> 'done') then raise exception 'jobs_not_done'; end if;
  if exists (select 1 from issues where car_id = p_car and status = 'open') then raise exception 'open_issues'; end if;
  select gross into g from car_totals(p_car);
  select coalesce(sum(amount), 0) into dep from car_payments where car_id = p_car and kind = 'deposit';
  if g - dep > 0 then
    insert into car_payments (car_id, kind, amount, method, created_by) values (p_car, 'payment', g - dep, p_method, auth.uid());
  elsif dep - g > 0 then
    insert into car_payments (car_id, kind, amount, method, note, created_by)
    values (p_car, 'overpay_return', dep - g, p_method, 'Zwrot nadpłaconej zaliczki', auth.uid());
  end if;
  update cars set closed_at = now(), pay_method = p_method, paid_gross = g where id = p_car;
  return g;
end $$;

-- ---------- operating expenses ----------
create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  spent_on date not null default current_date,
  category text not null check (category in ('fuel', 'supplies', 'tools', 'transport', 'office', 'other')),
  amount_gross numeric(10, 2) not null check (amount_gross > 0),
  vat_rate numeric(4, 1) not null default 23,
  method pay_method not null default 'card',
  note text,
  receipt_path text,
  created_at timestamptz not null default now(),
  created_by uuid references profiles default auth.uid()
);
create index if not exists expenses_day_idx on expenses (spent_on);
alter table expenses enable row level security;
drop policy if exists expenses_read on expenses;
create policy expenses_read on expenses for select using (my_role() = 'owner' or (is_staff() and created_by = auth.uid()));
drop policy if exists expenses_add on expenses;
create policy expenses_add on expenses for insert with check (is_staff() and created_by = auth.uid());
drop policy if exists expenses_edit on expenses;
create policy expenses_edit on expenses for update using (my_role() = 'owner');
drop policy if exists expenses_del on expenses;
create policy expenses_del on expenses for delete
  using (my_role() = 'owner' or (is_staff() and created_by = auth.uid() and created_at > now() - interval '24 hours'));

-- ---------- salaries: running balance, any amount can be paid ----------
alter table payouts add column if not exists note text;

-- what each technician has earned (handed-over cars), lost to refunds and been paid, up to now
create or replace function worker_balances() returns table (user_id uuid, earned numeric, deducted numeric, paid numeric, balance numeric)
language sql stable security definer set search_path = public as $$
  with e as (
    select js.user_id, sum(coalesce(js.amount, round(coalesce(jp.price_net, 0) * js.pct / 100, 2))) v
    from job_shares js join jobs j on j.id = js.job_id join cars c on c.id = j.car_id left join job_prices jp on jp.job_id = j.id
    where c.closed_at is not null and js.pct is not null group by js.user_id
  ), a as (select user_id, sum(amount) v from worker_adjustments group by user_id),
  p as (select user_id, sum(amount) v from payouts group by user_id)
  select pr.id, coalesce(e.v, 0), coalesce(a.v, 0), coalesce(p.v, 0), coalesce(e.v, 0) + coalesce(a.v, 0) - coalesce(p.v, 0)
  from profiles pr left join e on e.user_id = pr.id left join a on a.user_id = pr.id left join p on p.user_id = pr.id
  where my_role() = 'owner' and (pr.role = 'tech' or e.v is not null or p.v is not null)
$$;

create or replace function pay_worker_amount(p_user uuid, p_amount numeric, p_note text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if my_role() is distinct from 'owner' then raise exception 'forbidden'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'bad_amount'; end if;
  insert into payouts (user_id, period_from, period_to, amount, jobs_count, paid_by, note)
  values (p_user, now(), now(), round(p_amount, 2), 0, auth.uid(), nullif(trim(p_note), '')) returning id into pid;
  return pid;
end $$;

create or replace function delete_payout(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if my_role() is distinct from 'owner' then raise exception 'forbidden'; end if;
  update job_shares set payout_id = null where payout_id = p_id;
  delete from payouts where id = p_id;
end $$;

-- ---------- access ----------
grant select on car_payments, worker_adjustments to authenticated;
grant select, insert, update, delete on expenses to authenticated;
grant all on car_payments, worker_adjustments, expenses to service_role;
revoke execute on function add_car_payment, delete_car_payment, worker_balances, pay_worker_amount, delete_payout from public, anon;
grant execute on function add_car_payment, delete_car_payment, worker_balances, pay_worker_amount, delete_payout, close_car to authenticated, service_role;

-- Blacharka and Lakiernia are one division now: "Blacharka i lakiernia" (code 'body').
-- Moves technicians, jobs (also on cars already in the workshop) and catalog services from 'paint' to 'body'.
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run again.
update profiles set dept = 'body' where dept = 'paint';
update services set dept = 'body' where dept = 'paint';
update jobs set dept = 'body' where dept = 'paint';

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
