-- STEP 1 of 2: new division "Wulkanizacja / Шиномонтаж / Shinomontaj".
-- Run this first (SQL Editor > New query > paste > Run), then run 0009_tires_step2.sql.
-- Postgres only lets the new division be used after this step has been saved.
alter type dept add value if not exists 'tire' after 'mech';
