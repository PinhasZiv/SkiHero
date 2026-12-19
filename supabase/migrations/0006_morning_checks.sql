-- 0006_morning_checks.sql: the knee the morning after a session (pain 0-10
-- and whether it is more swollen than the day before), one answer a day.
-- Personal like the rest of the workout data: only its owner may read or
-- change a row. Also lets the reminder log record the morning push.

create table if not exists public.workout_morning_checks (
  user_id       uuid not null default auth.uid()
                references public.profiles(id) on delete cascade,
  check_on      date not null,
  pain          smallint not null check (pain between 0 and 10),
  more_swelling boolean not null default false,
  created_at    timestamptz not null default now(),
  primary key (user_id, check_on)
);

alter table public.workout_morning_checks enable row level security;
revoke all on public.workout_morning_checks from anon;
grant select, insert, update, delete on public.workout_morning_checks to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'workout_morning_checks' and policyname = 'workout_morning_checks_own'
  ) then
    create policy workout_morning_checks_own on public.workout_morning_checks
      for all to authenticated
      using (user_id = (select auth.uid()))
      with check (user_id = (select auth.uid()));
  end if;
end
$$;

-- The reminder log's slot list gains 'morning'. Replaced, not dropped: the
-- new check allows every slot the old one did.
alter table public.workout_reminder_log drop constraint if exists workout_reminder_log_slot_check;
alter table public.workout_reminder_log
  add constraint workout_reminder_log_slot_check check (slot in ('fixed', 'start', 'evening', 'morning'));
