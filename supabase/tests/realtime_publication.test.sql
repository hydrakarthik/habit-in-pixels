-- pgTAP: realtime publication membership.
-- Requirement 2.1: clients subscribe to daily_records and user_profiles changes,
-- so both tables must be in the supabase_realtime publication.
--
-- Assumes supabase-schema.sql, supabase/rls.sql, and supabase/triggers.sql
-- have been applied to the database under test. Run with `supabase test db`.

begin;

create extension if not exists pgtap with schema extensions;

select plan(3);

select ok(
  exists (select 1 from pg_publication where pubname = 'supabase_realtime'),
  'supabase_realtime publication exists'
);

select ok(
  exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'daily_records'
  ),
  'daily_records is in supabase_realtime'
);

select ok(
  exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'user_profiles'
  ),
  'user_profiles is in supabase_realtime'
);

select * from finish();

rollback;
