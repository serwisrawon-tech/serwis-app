-- Blacharka and Lakiernia are one division now: "Blacharka i lakiernia" (code 'body').
-- Moves technicians, jobs (also on cars already in the workshop) and catalog services from 'paint' to 'body'.
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run again.
update profiles set dept = 'body' where dept = 'paint';
update services set dept = 'body' where dept = 'paint';
update jobs set dept = 'body' where dept = 'paint';
