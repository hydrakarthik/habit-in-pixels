-- Habit in Pixels (LIFE QUEST) database schema.
-- Enums, tables, constraints, and indexes only.
-- RLS policies (task 4.2) and the recompute_profile trigger and realtime
-- publication setup (task 4.3) are added in separate steps.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.repeat_type as enum (
  'DAILY',
  'SPECIFIC_WEEKDAYS',
  'X_DAYS_PER_WEEK',
  'CUSTOM'
);

create type public.day_status as enum (
  'UNSCHEDULED',
  'SCHEDULED_PENDING',
  'COMPLETED',
  'MISSED'
);

-- ---------------------------------------------------------------------------
-- habits
-- Habits are never hard-deleted. daily_records references them with
-- ON DELETE RESTRICT.
-- ---------------------------------------------------------------------------

create table public.habits (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  title          text not null,
  icon           text not null,
  xp_reward      int  not null,
  start_date     date not null,
  repeat_type    public.repeat_type not null,
  repeat_days    int[] not null default '{}',
  reminder_time  time,
  is_archived    boolean not null default false,
  archived_on    date,
  created_at     timestamptz not null default now(),

  constraint habits_title_length_check check (char_length(title) between 1 and 60),
  constraint habits_xp_reward_check check (xp_reward between 1 and 500)
);

create index habits_user_id_idx on public.habits (user_id);

-- ---------------------------------------------------------------------------
-- daily_records
-- One row per (user, habit, local date). Snapshots of title and XP are
-- written at record time so later habit edits do not change history.
-- ---------------------------------------------------------------------------

create table public.daily_records (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users (id) on delete cascade,
  date                  date not null,
  habit_id              uuid not null references public.habits (id) on delete restrict,
  status                public.day_status not null,
  completed_at          timestamptz,
  habit_title_snapshot  text not null,
  xp_awarded            int not null default 0,

  constraint daily_records_user_habit_date_key unique (user_id, habit_id, date),
  -- Written values only. UNSCHEDULED is derived when no row exists.
  constraint daily_records_written_status_check
    check (status in ('SCHEDULED_PENDING', 'COMPLETED', 'MISSED'))
);

create index daily_records_user_id_idx on public.daily_records (user_id);
create index daily_records_date_idx on public.daily_records (date);

-- ---------------------------------------------------------------------------
-- user_profiles
-- total_xp, level, current_streak, and longest_streak are derived by the
-- recompute_profile trigger (task 4.3).
-- ---------------------------------------------------------------------------

create table public.user_profiles (
  user_id                    uuid primary key references auth.users (id) on delete cascade,
  player_name                text not null default 'KARTHIK',
  total_xp                   int not null default 0,
  level                      int not null default 1,
  current_streak             int not null default 0,
  longest_streak             int not null default 0,
  morning_reminder_time      time not null default '08:00',
  evening_streak_alert_time  time not null default '20:30',
  notifications_enabled      boolean not null default false,
  timezone                   text not null default 'UTC',
  unlocked_achievements      jsonb not null default '[]'::jsonb
);

-- ---------------------------------------------------------------------------
-- push_subscriptions
-- One row per device push endpoint.
-- ---------------------------------------------------------------------------

create table public.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  device_label  text not null,
  subscription  jsonb not null,
  created_at    timestamptz not null default now()
);

create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

-- ---------------------------------------------------------------------------
-- notification_log
-- Dedupe table for the send-reminders Edge Function. Only the service role
-- writes to it. ref_id is NULL for MORNING and EVENING reminders, so the
-- unique index maps NULL to the zero UUID.
-- ---------------------------------------------------------------------------

create table public.notification_log (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  kind        text not null,
  ref_id      uuid,
  local_date  date not null,
  sent_at     timestamptz not null default now(),

  constraint notification_log_kind_check check (kind in ('MORNING', 'EVENING', 'HABIT'))
);

create unique index notification_log_dedupe_key
  on public.notification_log (
    user_id,
    kind,
    coalesce(ref_id, '00000000-0000-0000-0000-000000000000'::uuid),
    local_date
  );
