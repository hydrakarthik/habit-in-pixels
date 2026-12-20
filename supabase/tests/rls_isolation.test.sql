-- pgTAP: row level security isolation between two users.
-- Requirements 2.1 (each user only syncs their own rows).
--
-- Assumes supabase-schema.sql, supabase/rls.sql, and supabase/triggers.sql
-- have been applied to the database under test. Run with `supabase test db`.
-- Everything runs in one transaction and is rolled back at the end.

begin;

create extension if not exists pgtap with schema extensions;

select plan(33);

-- ---------------------------------------------------------------------------
-- Helper: run a statement and return the number of rows it affected.
-- SECURITY INVOKER, so RLS applies to whichever role calls it.
-- ---------------------------------------------------------------------------

create function pg_temp.rows_affected(stmt text)
returns int
language plpgsql
as $f$
declare
  n int;
begin
  execute stmt;
  get diagnostics n = row_count;
  return n;
end;
$f$;

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres, RLS bypassed)
--   User A 11111111-..., User B 22222222-...
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.local');

insert into public.habits (id, user_id, title, icon, xp_reward, start_date, repeat_type) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'A habit', 'sword', 10, '2024-01-01', 'DAILY'),
  ('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'B habit', 'shield', 20, '2024-01-01', 'DAILY');

-- The recompute_profile trigger creates a user_profiles row for each user here.
insert into public.daily_records (id, user_id, date, habit_id, status, habit_title_snapshot, xp_awarded) values
  ('aaaaaaaa-0000-0000-0000-0000000000d1', '11111111-1111-1111-1111-111111111111', '2024-01-01', 'aaaaaaaa-0000-0000-0000-000000000001', 'COMPLETED', 'A habit', 10),
  ('bbbbbbbb-0000-0000-0000-0000000000d1', '22222222-2222-2222-2222-222222222222', '2024-01-01', 'bbbbbbbb-0000-0000-0000-000000000001', 'COMPLETED', 'B habit', 20);

insert into public.push_subscriptions (id, user_id, device_label, subscription) values
  ('aaaaaaaa-0000-0000-0000-0000000000f1', '11111111-1111-1111-1111-111111111111', 'A phone', '{"endpoint":"https://push.test/a"}'),
  ('bbbbbbbb-0000-0000-0000-0000000000f1', '22222222-2222-2222-2222-222222222222', 'B phone', '{"endpoint":"https://push.test/b"}');

insert into public.notification_log (id, user_id, kind, local_date) values
  ('aaaaaaaa-0000-0000-0000-0000000000e1', '11111111-1111-1111-1111-111111111111', 'MORNING', '2024-01-01');

-- ---------------------------------------------------------------------------
-- Structure
-- ---------------------------------------------------------------------------

select is(
  (select count(*)::int
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('habits', 'daily_records', 'user_profiles', 'push_subscriptions', 'notification_log')
      and c.relrowsecurity),
  5,
  'RLS is enabled on all five client-facing tables'
);

select is(
  (select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'notification_log'),
  0,
  'notification_log has no policies (service role only)'
);

-- ---------------------------------------------------------------------------
-- Act as user A
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

-- habits
select results_eq(
  $$select id from public.habits order by id$$,
  $$values ('aaaaaaaa-0000-0000-0000-000000000001'::uuid)$$,
  'A sees only their own habits'
);

select throws_ok(
  $$insert into public.habits (user_id, title, icon, xp_reward, start_date, repeat_type)
    values ('22222222-2222-2222-2222-222222222222', 'forged', 'x', 10, '2024-01-01', 'DAILY')$$,
  '42501', null,
  'A cannot insert a habit owned by B'
);

select is(
  pg_temp.rows_affected($$update public.habits set title = 'hacked' where id = 'bbbbbbbb-0000-0000-0000-000000000001'$$),
  0,
  'A cannot update B''s habit'
);

select is(
  pg_temp.rows_affected($$delete from public.habits where id = 'bbbbbbbb-0000-0000-0000-000000000001'$$),
  0,
  'A cannot delete B''s habit'
);

select is(
  pg_temp.rows_affected($$insert into public.habits (user_id, title, icon, xp_reward, start_date, repeat_type)
    values ('11111111-1111-1111-1111-111111111111', 'A second habit', 'book', 15, '2024-01-02', 'DAILY')$$),
  1,
  'A can insert their own habit'
);

-- daily_records
select results_eq(
  $$select id from public.daily_records order by id$$,
  $$values ('aaaaaaaa-0000-0000-0000-0000000000d1'::uuid)$$,
  'A sees only their own daily_records'
);

select throws_ok(
  $$insert into public.daily_records (user_id, date, habit_id, status, habit_title_snapshot, xp_awarded)
    values ('22222222-2222-2222-2222-222222222222', '2024-01-02', 'bbbbbbbb-0000-0000-0000-000000000001', 'COMPLETED', 'B habit', 500)$$,
  '42501', null,
  'A cannot insert a daily_record owned by B'
);

select is(
  pg_temp.rows_affected($$update public.daily_records set xp_awarded = 0, status = 'MISSED' where id = 'bbbbbbbb-0000-0000-0000-0000000000d1'$$),
  0,
  'A cannot update B''s daily_record'
);

select is(
  pg_temp.rows_affected($$delete from public.daily_records where id = 'bbbbbbbb-0000-0000-0000-0000000000d1'$$),
  0,
  'A cannot delete B''s daily_record'
);

select throws_ok(
  $$update public.daily_records set user_id = '22222222-2222-2222-2222-222222222222' where id = 'aaaaaaaa-0000-0000-0000-0000000000d1'$$,
  '42501', null,
  'A cannot reassign their own daily_record to B'
);

-- user_profiles
select results_eq(
  $$select user_id from public.user_profiles order by user_id$$,
  $$values ('11111111-1111-1111-1111-111111111111'::uuid)$$,
  'A sees only their own user_profile'
);

select is(
  pg_temp.rows_affected($$update public.user_profiles set total_xp = 0, player_name = 'hacked' where user_id = '22222222-2222-2222-2222-222222222222'$$),
  0,
  'A cannot update B''s user_profile'
);

select is(
  pg_temp.rows_affected($$delete from public.user_profiles where user_id = '22222222-2222-2222-2222-222222222222'$$),
  0,
  'A cannot delete B''s user_profile'
);

select throws_ok(
  $$insert into public.user_profiles (user_id) values ('22222222-2222-2222-2222-222222222222')$$,
  '42501', null,
  'A cannot insert a user_profile for B'
);

-- push_subscriptions
select results_eq(
  $$select id from public.push_subscriptions order by id$$,
  $$values ('aaaaaaaa-0000-0000-0000-0000000000f1'::uuid)$$,
  'A sees only their own push_subscriptions'
);

select throws_ok(
  $$insert into public.push_subscriptions (user_id, device_label, subscription)
    values ('22222222-2222-2222-2222-222222222222', 'forged', '{"endpoint":"https://evil.test"}')$$,
  '42501', null,
  'A cannot insert a push_subscription owned by B'
);

select is(
  pg_temp.rows_affected($$update public.push_subscriptions set device_label = 'hacked' where id = 'bbbbbbbb-0000-0000-0000-0000000000f1'$$),
  0,
  'A cannot update B''s push_subscription'
);

select is(
  pg_temp.rows_affected($$delete from public.push_subscriptions where id = 'bbbbbbbb-0000-0000-0000-0000000000f1'$$),
  0,
  'A cannot delete B''s push_subscription'
);

-- notification_log: no client access at all, even to the user's own rows
select is(
  (select count(*)::int from public.notification_log),
  0,
  'A cannot read notification_log, including their own row'
);

select throws_ok(
  $$insert into public.notification_log (user_id, kind, local_date)
    values ('11111111-1111-1111-1111-111111111111', 'EVENING', '2024-01-01')$$,
  '42501', null,
  'A cannot insert into notification_log, even for themselves'
);

select is(
  pg_temp.rows_affected($$update public.notification_log set kind = 'EVENING' where id = 'aaaaaaaa-0000-0000-0000-0000000000e1'$$),
  0,
  'A cannot update notification_log'
);

select is(
  pg_temp.rows_affected($$delete from public.notification_log where id = 'aaaaaaaa-0000-0000-0000-0000000000e1'$$),
  0,
  'A cannot delete from notification_log'
);

-- recompute_profile is trigger-only
select throws_ok(
  $$select public.recompute_profile('22222222-2222-2222-2222-222222222222')$$,
  '42501', null,
  'authenticated clients cannot call recompute_profile directly'
);

-- ---------------------------------------------------------------------------
-- Act as user B
-- ---------------------------------------------------------------------------

set local request.jwt.claims to '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

select results_eq(
  $$select id from public.habits order by id$$,
  $$values ('bbbbbbbb-0000-0000-0000-000000000001'::uuid)$$,
  'B sees only their own habits, not the ones A created'
);

select results_eq(
  $$select id from public.daily_records order by id$$,
  $$values ('bbbbbbbb-0000-0000-0000-0000000000d1'::uuid)$$,
  'B sees only their own daily_records'
);

-- ---------------------------------------------------------------------------
-- Act as anon (signed out)
-- ---------------------------------------------------------------------------

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select is(
  (select (select count(*) from public.habits)
        + (select count(*) from public.daily_records)
        + (select count(*) from public.user_profiles)
        + (select count(*) from public.push_subscriptions)
        + (select count(*) from public.notification_log))::int,
  0,
  'anon sees no rows in any table'
);

-- ---------------------------------------------------------------------------
-- Back to postgres: B's rows and the log row survived A's attempts
-- ---------------------------------------------------------------------------

reset role;

select is(
  (select title from public.habits where id = 'bbbbbbbb-0000-0000-0000-000000000001'),
  'B habit',
  'B''s habit is unchanged'
);

select is(
  (select count(*)::int from public.daily_records
    where id = 'bbbbbbbb-0000-0000-0000-0000000000d1'
      and user_id = '22222222-2222-2222-2222-222222222222'
      and status = 'COMPLETED'
      and xp_awarded = 20),
  1,
  'B''s daily_record is unchanged'
);

select is(
  (select device_label from public.push_subscriptions where id = 'bbbbbbbb-0000-0000-0000-0000000000f1'),
  'B phone',
  'B''s push_subscription is unchanged'
);

select is(
  (select kind from public.notification_log where id = 'aaaaaaaa-0000-0000-0000-0000000000e1'),
  'MORNING',
  'notification_log row is unchanged'
);

select results_eq(
  $$select player_name, total_xp from public.user_profiles where user_id = '22222222-2222-2222-2222-222222222222'$$,
  $$values ('KARTHIK'::text, 20)$$,
  'B''s user_profile is unchanged'
);

select * from finish();

rollback;
