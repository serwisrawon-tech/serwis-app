-- STEP 2 of 2: tyre services in the catalog. Run after 0008_tires_step1.sql. Safe to run again.
update services set dept = 'tire' where name_pl = 'Wymiana opon' and dept = 'mech';

insert into services (name_pl, name_ru, name_uz, dept, sort)
select v.pl, v.ru, v.uz, 'tire'::dept, v.s from (values
  ('Sezonowa wymiana kół', 'Сезонная замена колёс', 'Mavsumiy g‘ildirak almashtirish', 8),
  ('Wyważanie kół', 'Балансировка колёс', 'G‘ildiraklarni balanslash', 8),
  ('Naprawa opony (łatka)', 'Ремонт шины (латка)', 'Shinani ta’mirlash (yamoq)', 9),
  ('Geometria kół (zbieżność)', 'Сход-развал', 'Razval-sxojdeniye', 9),
  ('Prostowanie felgi', 'Правка диска', 'Diskni to‘g‘rilash', 10),
  ('Wymiana czujnika ciśnienia (TPMS)', 'Замена датчика давления (TPMS)', 'Bosim datchigini almashtirish (TPMS)', 10),
  ('Przechowywanie opon', 'Хранение шин', 'Shinalarni saqlash', 11)
) as v (pl, ru, uz, s)
where not exists (select 1 from services s where s.name_pl = v.pl);
