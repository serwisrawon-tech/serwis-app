-- Plate number becomes optional at car intake.
-- Run once in Supabase: SQL Editor > New query > paste > Run.
alter table cars alter column plate drop not null;
