-- 0009_light_week.sql: a switch for the light third week of phases 2 and 3.
-- On by default, so every existing program keeps its light week.

alter table public.workout_settings add column if not exists light_week boolean not null default true;
