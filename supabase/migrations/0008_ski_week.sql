-- 0008_ski_week.sql: the ski week. The day back from the trip on the
-- settings, the end-of-day knee check of each ski day, and two more slots in
-- the reminder log for the trip's morning and evening reminders.

alter table public.workout_settings add column if not exists return_date date;
alter table public.workout_settings drop constraint if exists workout_settings_return_after_goal;
alter table public.workout_settings
  add constraint workout_settings_return_after_goal check (return_date is null or return_date > goal_date);

create table if not exists public.workout_ski_days (
  user_id      uuid not null default auth.uid()
               references public.profiles(id) on delete cascade,
  ski_on       date not null,
  pain         smallint not null check (pain between 0 and 10),
  new_swelling boolean not null default false,
  gave_way     boolean not null default false,
  note         text check (char_length(note) <= 500),
  created_at   timestamptz not null default now(),
  primary key (user_id, ski_on)
);

alter table public.workout_ski_days enable row level security;
revoke all on public.workout_ski_days from anon;
grant select, insert, update, delete on public.workout_ski_days to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'workout_ski_days' and policyname = 'workout_ski_days_own'
  ) then
    create policy workout_ski_days_own on public.workout_ski_days
      for all to authenticated
      using (user_id = (select auth.uid()))
      with check (user_id = (select auth.uid()));
  end if;
end
$$;

-- Replaced, not dropped: the new check allows every slot the old one did.
alter table public.workout_reminder_log drop constraint if exists workout_reminder_log_slot_check;
alter table public.workout_reminder_log
  add constraint workout_reminder_log_slot_check
  check (slot in ('fixed', 'start', 'evening', 'morning', 'trip_morning', 'trip_evening'));
