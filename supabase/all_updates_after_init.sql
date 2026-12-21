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
grant execute on all functions in schema public to anon, authenticated, service_role;
