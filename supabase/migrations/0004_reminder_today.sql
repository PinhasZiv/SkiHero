-- Today's own reminder time: a snooze from the notification, or another time
-- picked in the app, for one day only. One row per person and day; a new time
-- for the same day replaces the old one. While a row stands for the day,
-- send-reminders sends the reminder at `remind_at` instead of 09:15 and the
-- usual time, and keeps the evening one only if there is room for it (see
-- _shared/workoutReminders.ts).
--
-- Safe to re-run: every create is "if not exists" or guarded.

create table if not exists public.workout_reminder_overrides (
  user_id    uuid not null default auth.uid()
             references public.profiles(id) on delete cascade,
  -- The person's own local date the time is for.
  local_date date not null,
  -- Minutes since midnight on their own clock: 0 (00:00) to 1439 (23:59).
  remind_at  smallint not null check (remind_at between 0 and 1439),
  -- When send-reminders sent the reminder for this time. Claimed by an
  -- update that only matches while it is still null, so two overlapping cron
  -- runs cannot both send it. A new time sets it back to null.
  sent_at    timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, local_date)
);

-- Owner only, for every verb - the same rule as every other workout table.
alter table public.workout_reminder_overrides enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'workout_reminder_overrides'
      and policyname = 'workout_reminder_overrides_own'
  ) then
    create policy workout_reminder_overrides_own on public.workout_reminder_overrides
      for all to authenticated
      using (user_id = (select auth.uid()))
      with check (user_id = (select auth.uid()));
  end if;
end;
$$;

revoke all on public.workout_reminder_overrides from anon;
grant select, insert, update, delete on public.workout_reminder_overrides to authenticated;
