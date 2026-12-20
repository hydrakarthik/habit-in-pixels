-- pgTAP: recompute_profile trigger keeps user_profiles totals in sync.
-- Requirement 11.1: total_xp = sum of xp_awarded over COMPLETED records.
-- Requirements 11.2 and 11.3 (level rule): finishing level L costs 100 * L + 300 XP,
-- and level is the highest L whose cumulative requirement is <= total_xp.
--
-- Assumes supabase-schema.sql, supabase/rls.sql, and supabase/triggers.sql
-- have been applied to the database under test. Run with `supabase test db`.
-- Everything runs in one transaction and is rolled back at the end.

begin;

create extension if not exists pgtap with schema extensions;

select plan(14);

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres)
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local');

insert into public.habits (id, user_id, title, icon, xp_reward, start_date, repeat_type) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'A habit', 'sword', 100, '2024-01-01', 'DAILY'),
  ('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'B habit', 'shield', 100, '2024-01-01', 'DAILY');

select has_trigger(
  'public', 'daily_records', 'daily_records_recompute_profile',
  'daily_records has the recompute_profile trigger'
);

-- ---------------------------------------------------------------------------
-- Client writes as user A. The trigger is SECURITY DEFINER, so it must update
-- the profile even though A cannot call recompute_profile directly.
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

insert into public.daily_records (id, user_id, date, habit_id, status, habit_title_snapshot, xp_awarded) values
  ('aaaaaaaa-0000-0000-0000-0000000000d1', '11111111-1111-1111-1111-111111111111', '2024-01-01', 'aaaaaaaa-0000-0000-0000-000000000001', 'COMPLETED', 'A habit', 100);

select results_eq(
  $$select total_xp, level from public.user_profiles where user_id = '11111111-1111-1111-1111-111111111111'$$,
  $$values (100, 1)$$,
  'first COMPLETED record creates the profile with its XP'
);

insert into public.daily_records (id, user_id, date, habit_id, status, habit_title_snapshot, xp_awarded) values
  ('aaaaaaaa-0000-0000-0000-0000000000d2', '11111111-1111-1111-1111-111111111111', '2024-01-02', 'aaaaaaaa-0000-0000-0000-000000000001', 'COMPLETED', 'A habit', 250),
  ('aaaaaaaa-0000-0000-0000-0000000000d3', '11111111-1111-1111-1111-111111111111', '2024-01-03', 'aaaaaaaa-0000-0000-0000-000000000001', 'MISSED', 'A habit', 999),
  ('aaaaaaaa-0000-0000-0000-0000000000d4', '11111111-1111-1111-1111-111111111111', '2024-01-04', 'aaaaaaaa-0000-0000-0000-000000000001', 'SCHEDULED_PENDING', 'A habit', 75);

select results_eq(
  $$select total_xp, level from public.user_profiles where user_id = '11111111-1111-1111-1111-111111111111'$$,
  $$values (350, 1)$$,
  'MISSED and SCHEDULED_PENDING xp_awarded is not counted'
);

insert into public.daily_records (id, user_id, date, habit_id, status, habit_title_snapshot, xp_awarded) values
  ('aaaaaaaa-0000-0000-0000-0000000000d5', '11111111-1111-1111-1111-111111111111', '2024-01-05', 'aaaaaaaa-0000-0000-0000-000000000001', 'COMPLETED', 'A habit', 50);

select results_eq(
  $$select total_xp, level from public.user_profiles where user_id = '11111111-1111-1111-1111-111111111111'$$,
  $$values (400, 2)$$,
  '400 XP reaches level 2 exactly (level 1 costs 100 * 1 + 300)'
);

update public.daily_records set status = 'SCHEDULED_PENDING'
 where id = 'aaaaaaaa-0000-0000-0000-0000000000d5';

select results_eq(
  $$select total_xp, level from public.user_profiles where user_id = '11111111-1111-1111-1111-111111111111'$$,
  $$values (350, 1)$$,
  'uncompleting a record removes its XP and drops the level'
);

update public.daily_records set status = 'COMPLETED'
 where id = 'aaaaaaaa-0000-0000-0000-0000000000d3';

select results_eq(
  $$select total_xp, level from public.user_profiles where user_id = '11111111-1111-1111-1111-111111111111'$$,
  $$values (1349, 3)$$,
  'MISSED to COMPLETED adds its XP (cumulative 900 <= 1349 < 1500)'
);

update public.daily_records set xp_awarded = 1150
 where id = 'aaaaaaaa-0000-0000-0000-0000000000d3';

select results_eq(
  $$select total_xp, level from public.user_profiles where user_id = '11111111-1111-1111-1111-111111111111'$$,
  $$values (1500, 4)$$,
  'changing xp_awarded on a COMPLETED record updates the total (1500 reaches level 4)'
);

delete from public.daily_records where id = 'aaaaaaaa-0000-0000-0000-0000000000d2';

select results_eq(
  $$select total_xp, level from public.user_profiles where user_id = '11111111-1111-1111-1111-111111111111'$$,
  $$values (1250, 3)$$,
  'deleting a COMPLETED record removes its XP'
);

-- ---------------------------------------------------------------------------
-- Writes for user B (as postgres) do not touch A's profile
-- ---------------------------------------------------------------------------

reset role;

insert into public.daily_records (id, user_id, date, habit_id, status, habit_title_snapshot, xp_awarded) values
  ('bbbbbbbb-0000-0000-0000-0000000000d1', '22222222-2222-2222-2222-222222222222', '2024-01-01', 'bbbbbbbb-0000-0000-0000-000000000001', 'COMPLETED', 'B habit', 5000);

select results_eq(
  $$select total_xp, level from public.user_profiles where user_id = '11111111-1111-1111-1111-111111111111'$$,
  $$values (1250, 3)$$,
  'B''s records do not change A''s totals'
);

select results_eq(
  $$select total_xp, level from public.user_profiles where user_id = '22222222-2222-2222-2222-222222222222'$$,
  $$values (5000, 8)$$,
  'B''s profile is computed from B''s records only (cumulative 4900 <= 5000 < 6000)'
);

-- Level 12 boundary used by the demo seed: cumulative(12) = 9900.
update public.daily_records set xp_awarded = 9899
 where id = 'bbbbbbbb-0000-0000-0000-0000000000d1';

select results_eq(
  $$select total_xp, level from public.user_profiles where user_id = '22222222-2222-2222-2222-222222222222'$$,
  $$values (9899, 11)$$,
  '9899 XP is still level 11'
);

update public.daily_records set xp_awarded = 9900
 where id = 'bbbbbbbb-0000-0000-0000-0000000000d1';

select results_eq(
  $$select total_xp, level from public.user_profiles where user_id = '22222222-2222-2222-2222-222222222222'$$,
  $$values (9900, 12)$$,
  '9900 XP reaches level 12'
);

-- ---------------------------------------------------------------------------
-- Sweep: the trigger's level matches an independent sum of 100 * l + 300
-- for every total from 0 to 12000 in steps of 37.
-- ---------------------------------------------------------------------------

create temp table level_mismatch (total int, got int, expected int);

do $$
declare
  t        int;
  got_xp   int;
  got_lvl  int;
  expected int;
begin
  for t in select generate_series(0, 12000, 37) loop
    update public.daily_records set xp_awarded = t
     where id = 'bbbbbbbb-0000-0000-0000-0000000000d1';

    select total_xp, level into got_xp, got_lvl
      from public.user_profiles
     where user_id = '22222222-2222-2222-2222-222222222222';

    select max(l) into expected
      from generate_series(1, 200) as l
     where (select coalesce(sum(100 * k + 300), 0) from generate_series(1, l - 1) as k) <= t;

    if got_xp is distinct from t or got_lvl is distinct from expected then
      insert into level_mismatch values (t, got_lvl, expected);
    end if;
  end loop;
end;
$$;

select is(
  (select count(*)::int from level_mismatch),
  0,
  'total_xp and level match the 100 * L + 300 rule across a sweep of totals'
);

-- Uncompleting every record returns the profile to zero XP and level 1.
update public.daily_records set status = 'MISSED'
 where user_id = '11111111-1111-1111-1111-111111111111';

select results_eq(
  $$select total_xp, level from public.user_profiles where user_id = '11111111-1111-1111-1111-111111111111'$$,
  $$values (0, 1)$$,
  'no COMPLETED records means 0 XP and level 1'
);

select * from finish();

rollback;
