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
