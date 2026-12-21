-- Parts can be written down at intake before they are ordered and priced.
-- Run once in Supabase: SQL Editor > New query > paste > Run.
alter type part_status add value if not exists 'needed' before 'ordered';
