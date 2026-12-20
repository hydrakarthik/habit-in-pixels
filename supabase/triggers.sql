-- Habit in Pixels (LIFE QUEST) derived-totals triggers and realtime setup.
-- Run after supabase-schema.sql. Safe to re-run (CREATE OR REPLACE,
-- DROP TRIGGER IF EXISTS, and duplicate-tolerant publication changes).
--
-- Rules implemented here (see design.md, Triggers and Domain Rules):
--   total_xp        = sum of xp_awarded over COMPLETED daily_records
--   level           = highest L with cumulative(L) <= total_xp,
--                     cumulative(L) = (L - 1) * (50 * L + 300)
--   qualifying day  = at least one scheduled record that day, and every
--                     scheduled record that day is COMPLETED
--   current_streak  = run of qualifying days ending today (UTC). If today
--                     does not qualify yet, the run ending yesterday counts.
--   longest_streak  = longest run of qualifying days, at least current_streak.

-- ---------------------------------------------------------------------------
-- Qualifying dates for one user
-- UNSCHEDULED is never written to daily_records, but it is excluded here so
-- the rule holds if that ever changes.
-- ---------------------------------------------------------------------------

create or replace function public.profile_qualifying_dates(p_user uuid)
returns setof date
language sql
stable
security definer
set search_path = public
as $$
  select dr.date
  from public.daily_records dr
  where dr.user_id = p_user
  group by dr.date
  having count(*) filter (where dr.status <> 'UNSCHEDULED') > 0
     and count(*) filter (where dr.status not in ('UNSCHEDULED', 'COMPLETED')) = 0;
$$;

-- ---------------------------------------------------------------------------
-- Recompute one user's profile totals and streaks
-- ---------------------------------------------------------------------------

create or replace function public.recompute_profile(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today   date := (now() at time zone 'UTC')::date;
  v_anchor  date;
  v_total   int;
  v_level   int := 1;
  v_current int := 0;
  v_longest int := 0;
begin
  if p_user is null then
    return;
  end if;

  select coalesce(sum(xp_awarded), 0)::int
    into v_total
    from public.daily_records
   where user_id = p_user
     and status = 'COMPLETED';

  -- cumulative(L + 1) = L * (50 * (L + 1) + 300). Climb while the next level is reached.
  while v_level * (50 * (v_level + 1) + 300) <= v_total loop
    v_level := v_level + 1;
  end loop;

  -- Today counts when it qualifies. Otherwise the streak is anchored at yesterday.
  v_anchor := case
    when exists (
      select 1 from public.profile_qualifying_dates(p_user) as qd(d) where d = v_today
    ) then v_today
    else v_today - 1
  end;

  -- Group consecutive qualifying dates into islands. A date minus its row number
  -- is constant within a run. Only dates up to today count toward the current run.
  v_current := (
    with islands as (
      select d, d - (row_number() over (order by d))::int as grp
      from public.profile_qualifying_dates(p_user) as qd(d)
      where d <= v_today
    )
    select count(*)::int
    from islands
    where grp = (select grp from islands where d = v_anchor)
  );

  v_longest := coalesce((
    with islands as (
      select d, d - (row_number() over (order by d))::int as grp
      from public.profile_qualifying_dates(p_user) as qd(d)
    ),
    runs as (
      select count(*) as len
      from islands
      group by grp
    )
    select max(len)::int from runs
  ), 0);

  v_longest := greatest(v_longest, v_current);

  -- Skip the write when the auth user is already gone (cascade delete).
  insert into public.user_profiles (user_id, total_xp, level, current_streak, longest_streak)
  select p_user, v_total, v_level, v_current, v_longest
  where exists (select 1 from auth.users where id = p_user)
  on conflict (user_id) do update
    set total_xp       = excluded.total_xp,
        level          = excluded.level,
        current_streak = excluded.current_streak,
        longest_streak = excluded.longest_streak;
end;
$$;

-- Only the trigger should call recompute_profile. Clients must not call it
-- directly for arbitrary user IDs.
revoke execute on function public.recompute_profile(uuid) from public, anon, authenticated;
revoke execute on function public.profile_qualifying_dates(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Trigger: keep user_profiles in sync with daily_records
-- ---------------------------------------------------------------------------

create or replace function public.trg_daily_records_recompute_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recompute_profile(old.user_id);
    return old;
  end if;

  perform public.recompute_profile(new.user_id);
  return new;
end;
$$;

revoke execute on function public.trg_daily_records_recompute_profile() from public, anon, authenticated;

drop trigger if exists daily_records_recompute_profile on public.daily_records;

create trigger daily_records_recompute_profile
  after insert or update or delete on public.daily_records
  for each row
  execute function public.trg_daily_records_recompute_profile();

-- ---------------------------------------------------------------------------
-- Realtime publication membership
-- Each statement has its own block so an existing membership does not skip the other.
-- ---------------------------------------------------------------------------

do $$
begin
  alter publication supabase_realtime add table public.daily_records;
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.user_profiles;
exception
  when duplicate_object then null;
end;
$$;
