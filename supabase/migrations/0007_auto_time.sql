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
