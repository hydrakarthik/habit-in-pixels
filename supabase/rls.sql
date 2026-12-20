-- Habit in Pixels (LIFE QUEST) row level security policies.
-- Run after supabase-schema.sql. Safe to re-run: every policy is dropped
-- with IF EXISTS before it is created.
--
-- Client access: authenticated users read and write only rows where
-- user_id = auth.uid(), on habits, daily_records, user_profiles, and
-- push_subscriptions.
--
-- notification_log has RLS enabled with no client policies, so only the
-- service role (which bypasses RLS) can read or write it. The send-reminders
-- Edge Function uses the service role key.

-- ---------------------------------------------------------------------------
-- Enable RLS
-- ---------------------------------------------------------------------------

alter table public.habits enable row level security;
alter table public.daily_records enable row level security;
alter table public.user_profiles enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_log enable row level security;

-- ---------------------------------------------------------------------------
-- habits
-- ---------------------------------------------------------------------------

drop policy if exists habits_select_own on public.habits;
create policy habits_select_own
  on public.habits
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists habits_insert_own on public.habits;
create policy habits_insert_own
  on public.habits
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists habits_update_own on public.habits;
create policy habits_update_own
  on public.habits
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists habits_delete_own on public.habits;
create policy habits_delete_own
  on public.habits
  for delete
  to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- daily_records
-- ---------------------------------------------------------------------------

drop policy if exists daily_records_select_own on public.daily_records;
create policy daily_records_select_own
  on public.daily_records
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists daily_records_insert_own on public.daily_records;
create policy daily_records_insert_own
  on public.daily_records
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists daily_records_update_own on public.daily_records;
create policy daily_records_update_own
  on public.daily_records
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists daily_records_delete_own on public.daily_records;
create policy daily_records_delete_own
  on public.daily_records
  for delete
  to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- user_profiles
-- ---------------------------------------------------------------------------

drop policy if exists user_profiles_select_own on public.user_profiles;
create policy user_profiles_select_own
  on public.user_profiles
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists user_profiles_insert_own on public.user_profiles;
create policy user_profiles_insert_own
  on public.user_profiles
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists user_profiles_update_own on public.user_profiles;
create policy user_profiles_update_own
  on public.user_profiles
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists user_profiles_delete_own on public.user_profiles;
create policy user_profiles_delete_own
  on public.user_profiles
  for delete
  to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- push_subscriptions
-- ---------------------------------------------------------------------------

drop policy if exists push_subscriptions_select_own on public.push_subscriptions;
create policy push_subscriptions_select_own
  on public.push_subscriptions
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists push_subscriptions_insert_own on public.push_subscriptions;
create policy push_subscriptions_insert_own
  on public.push_subscriptions
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists push_subscriptions_update_own on public.push_subscriptions;
create policy push_subscriptions_update_own
  on public.push_subscriptions
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists push_subscriptions_delete_own on public.push_subscriptions;
create policy push_subscriptions_delete_own
  on public.push_subscriptions
  for delete
  to authenticated
  using (user_id = auth.uid());

-- notification_log: no client policies by design (service role only).
