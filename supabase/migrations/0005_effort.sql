-- 0005_effort.sql: how hard a session felt and how long it took, and how
-- each exercise felt. All three are optional, so older rows and older copies
-- of the app keep working. Personal like the rest of the workout data: the
-- tables' owner-only policies from 0002 already cover the new columns.

alter table public.workout_sessions add column if not exists effort smallint;
alter table public.workout_sessions add column if not exists duration_min smallint;
alter table public.workout_exercise_logs add column if not exists feel text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'workout_sessions_effort_range') then
    alter table public.workout_sessions
      add constraint workout_sessions_effort_range check (effort between 1 and 5);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'workout_sessions_duration_range') then
    alter table public.workout_sessions
      add constraint workout_sessions_duration_range check (duration_min between 1 and 300);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'workout_exercise_logs_feel_values') then
    alter table public.workout_exercise_logs
      add constraint workout_exercise_logs_feel_values check (feel in ('easy', 'right', 'hard'));
  end if;
end
$$;
