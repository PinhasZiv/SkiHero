-- 0007_hop_tests.sql: the single-leg hop tests, two tries a leg, so the app
-- can show the left leg's symmetry against the right. One result a test a
-- day. Personal like the rest of the workout data: owner only.

create table if not exists public.workout_hop_tests (
  user_id    uuid not null default auth.uid()
             references public.profiles(id) on delete cascade,
  tested_on  date not null,
  test       text not null check (test in ('single', 'triple', 'crossover', 'timed')),
  left1      numeric not null check (left1 > 0),
  left2      numeric check (left2 > 0),
  right1     numeric not null check (right1 > 0),
  right2     numeric check (right2 > 0),
  created_at timestamptz not null default now(),
  primary key (user_id, tested_on, test)
);

alter table public.workout_hop_tests enable row level security;
revoke all on public.workout_hop_tests from anon;
grant select, insert, update, delete on public.workout_hop_tests to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'workout_hop_tests' and policyname = 'workout_hop_tests_own'
  ) then
    create policy workout_hop_tests_own on public.workout_hop_tests
      for all to authenticated
      using (user_id = (select auth.uid()))
      with check (user_id = (select auth.uid()));
  end if;
end
$$;
