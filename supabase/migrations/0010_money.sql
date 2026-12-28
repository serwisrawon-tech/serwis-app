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
