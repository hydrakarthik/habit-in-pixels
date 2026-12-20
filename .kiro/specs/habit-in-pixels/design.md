# Design Document

## Overview

Habit in Pixels (product name: LIFE QUEST: The Habit Tracking RPG) is a responsive React and TypeScript web app that works as an installable Progressive Web App (PWA). Players track daily habits as quests, earn XP, level up, and keep streaks. Data syncs in real time between phone and laptop through Supabase. Web Push delivers reminders even when the app is closed.

The design has three goals:

1. **Historical accuracy.** Daily outcomes are stored as immutable snapshots. Editing or archiving a habit changes only future behavior.
2. **One domain rule set.** A pure TypeScript domain engine derives statuses, XP, levels, streaks, and analytics. The Postgres schema enforces the same totals through triggers, so both sides agree.
3. **Offline-capable demo.** A LocalStorage adapter implements the same repository interface as the Supabase adapter. Demo Mode runs without any backend.

## Key Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Build tool | Vite + React 18 + TypeScript | Fast dev loop and first-class PWA plugin support. |
| Styling | Tailwind CSS with CSS variables for the two themes | Theme swap is a single class toggle on `<html>`. |
| PWA | `vite-plugin-pwa` in `injectManifest` mode with a custom `src/sw.ts` | Needed for custom `push` and `notificationclick` handlers. |
| Backend | Supabase (Postgres, Auth, Realtime, Edge Functions) | Managed auth, RLS, and realtime changes out of the box. |
| Data access | `QuestRepository` interface with `SupabaseRepository` and `LocalRepository` adapters | Demo Mode and cloud mode share UI and domain code. |
| Derived totals | Postgres triggers recompute `user_profiles` XP, level, and streaks from `daily_records` | Two devices writing at once cannot corrupt totals. |
| Historical snapshots | `daily_records` stores `habit_title_snapshot` and `xp_awarded` at write time | Past XP and titles survive later habit edits. |
| Scheduler | Supabase Edge Function `send-reminders` triggered every 5 minutes by `pg_cron` | Reminders fire without the app open. Deduplication uses `notification_log`. |
| Testing | Vitest for unit and example tests, `fast-check` for property tests | `fast-check` is the standard property library for TypeScript, and it runs in Vitest. |

## Architecture

```mermaid
flowchart LR
  subgraph Devices
    P[Phone PWA]
    L[Laptop browser PWA]
  end
  subgraph Client
    UI[React UI]
    DOM[Domain engine<br/>pure TypeScript]
    REPO[QuestRepository]
    SW[Service worker sw.ts]
  end
  subgraph Supabase
    AUTH[Auth]
    DB[(Postgres + RLS<br/>triggers)]
    RT[Realtime]
    EF[Edge Function<br/>send-reminders]
    CRON[pg_cron every 5 min]
  end
  PUSH[Browser push service]

  P --> UI
  L --> UI
  UI --> DOM
  UI --> REPO
  REPO -->|cloud mode| AUTH
  REPO -->|cloud mode| DB
  DB --> RT
  RT -->|postgres_changes| REPO
  SW -->|push and notificationclick| UI
  CRON --> EF
  EF -->|reads habits, records, subscriptions| DB
  EF -->|web-push with VAPID| PUSH
  PUSH --> SW
  REPO -->|demo mode| LS[(LocalStorage)]
```

### Layers

- **Domain engine (`src/domain/`)**: pure functions with no I/O. They take habits, records, and dates and return statuses, XP totals, levels, streaks, and analytics.
- **Repository (`src/data/`)**: the `QuestRepository` interface, with `SupabaseRepository` and `LocalRepository` adapters.
- **UI (`src/ui/`)**: screens, layouts, pixel components, and theme.
- **Service worker (`src/sw.ts`)**: precaching, push display, and notification clicks.
- **Server (`supabase/`)**: `supabase-schema.sql`, RLS policies, triggers, and the `send-reminders` Edge Function.

## Components and Interfaces

### QuestRepository

```ts
export interface QuestRepository {
  getSession(): Promise<AppSession | null>;
  signIn(email: string, password: string): Promise<AppSession>;
  signUp(email: string, password: string): Promise<AppSession>;
  signOut(): Promise<void>;

  listHabits(opts?: { includeArchived?: boolean }): Promise<Habit[]>;
  saveHabit(input: HabitInput, existingId?: string): Promise<Habit>;
  archiveHabit(habitId: string, archiveOn: IsoDate): Promise<void>;

  listRecords(from: IsoDate, to: IsoDate): Promise<DailyRecord[]>;
  setCompletion(habitId: string, date: IsoDate, completed: boolean, now: Date): Promise<DailyRecord>;
  freezePastDays(today: IsoDate): Promise<void>; // materializes MISSED and snapshots before today

  getProfile(): Promise<UserProfile>;
  updateReminderSettings(patch: ReminderSettingsPatch): Promise<UserProfile>;

  savePushSubscription(label: string, subscription: PushSubscriptionJSON): Promise<void>;
  removePushSubscription(id: string): Promise<void>;

  subscribe(listener: (event: RepoEvent) => void): () => void; // realtime or local change events
}
```

### Domain Engine

```ts
export function statusFor(habit: Habit, date: IsoDate, record: DailyRecord | undefined, today: IsoDate): DayStatus;
export function isScheduled(habit: Habit, date: IsoDate): boolean;
export function xpForLevel(level: number): number;            // 100 * level + 300
export function levelFromTotalXp(totalXp: number): LevelInfo; // { level, intoLevel, requiredForLevel }
export function computeStreaks(days: DayOutcome[]): { current: number; longest: number };
export function consistency(records: DailyRecord[], period: Period): ConsistencyResult;
export function unlockedTrophies(stats: LifetimeStats): TrophyId[];
```

Level rule: the XP needed to finish level `L` is `100 * L + 300`. Level 12 needs 1,500 XP, which matches the demo seed.

### Client Components

- `AuthScreen`: pixel-styled login and sign-up form, with a "Try Demo Mode" button.
- `AppShell`: responsive shell. Below 768 px it renders the compact header and bottom tab bar. At 768 px and above it renders the top navigation bar and split dashboard.
- `PlayerCard`: avatar sprite, level badge, segmented XP bar, and streak flame.
- `TodayQuests`: checklist with a date switcher, `QuestCard` items, and floating `+XP` feedback.
- `HabitEditorModal`: create, edit, or archive a habit. Includes icon picker, repeat rule, XP value, and optional reminder time.
- `CalendarView` and `Heatmap`: monthly calendar and a year grid of daily intensity.
- `AnalyticsView` and `JourneyView`: period tabs and lifetime stats.
- `TrophiesView`: badge grid with locked and unlocked states.
- `ReminderSettingsModal`: morning briefing, evening alert, enable toggles, and "Send Test Notification".
- `SyncBadge`: shows Live, Syncing, Offline, or Demo.
- `ThemeToggle` and `BellButton`: header controls.

### Service Worker (`src/sw.ts`)

- `precacheAndRoute(self.__WB_MANIFEST)` provides offline app-shell caching.
- `push` event: parses the JSON payload `{ title, body, tag, url }`, falls back to a default pixel-styled message if parsing fails, and calls `showNotification`.
- `notificationclick` event: closes the notification, then focuses an open client at `url` or opens a new window. The default `url` is `/?view=today`.

### Edge Function (`supabase/functions/send-reminders/index.ts`)

Runs on every 5-minute tick. For each user with `notifications_enabled = true`:

1. Convert `now()` to the user's `timezone`, then compute the local date and local time.
2. **Morning briefing**: if the local time is within the 5-minute window of `morning_reminder_time` and `notification_log` has no `(user_id, 'MORNING', local_date)` row, send the notification and insert that row.
3. **Evening streak alert**: if the local time is within the window of `evening_streak_alert_time`, incomplete quests exist for the local date, and no `(user_id, 'EVENING', local_date)` row exists, send it and insert the row.
4. **Per-habit reminders**: for each active habit with `reminder_time` in the window and a pending record for the local date, send it once per `(user_id, habit_id, local_date)`.
5. Remove any subscription whose push endpoint returns 404 or 410.

## Data Models

The schema is defined in `supabase-schema.sql` and mirrored by the TypeScript types in `src/data/schema.ts`. The schema below adds a few columns beyond the brief to support historical accuracy and time zones. These additions are called out explicitly.

### Enums

- `repeat_type`: `DAILY`, `SPECIFIC_WEEKDAYS`, `X_DAYS_PER_WEEK`, `CUSTOM`
- `day_status`: `UNSCHEDULED`, `SCHEDULED_PENDING`, `COMPLETED`, `MISSED`

### habits

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK auth.users | RLS scoped |
| title | text not null | |
| icon | text not null | Pixel icon key, such as `dumbbell`, `droplet`, `book`, `flame`, `lotus`. |
| xp_reward | int not null, check > 0 | |
| start_date | date not null | |
| repeat_type | repeat_type not null | |
| repeat_days | int[] not null default '{}' | Weekday numbers 0–6 for `SPECIFIC_WEEKDAYS`. Count per week for `X_DAYS_PER_WEEK`. Explicit day-of-month or interval list for `CUSTOM`. |
| reminder_time | time null | |
| is_archived | boolean not null default false | |
| archived_on | date null | **Addition.** Date from which the habit stops producing quests. |
| created_at | timestamptz not null default now() | |

Habits are never hard-deleted. Foreign keys from `daily_records` use `ON DELETE RESTRICT`.

### daily_records

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK | |
| date | date not null | `YYYY-MM-DD` in the user's local date. |
| habit_id | uuid FK habits | |
| status | day_status not null | Written values are `SCHEDULED_PENDING`, `COMPLETED`, or `MISSED`. `UNSCHEDULED` is derived when no row exists. |
| completed_at | timestamptz null | |
| habit_title_snapshot | text not null | **Addition.** Title at write time. |
| xp_awarded | int not null default 0 | **Addition.** XP fixed at write time. |
| | | Unique `(user_id, habit_id, date)`. |

Status transitions:

```text
(no row)  -- schedule reached --> SCHEDULED_PENDING
SCHEDULED_PENDING -- check on today --> COMPLETED   (xp_awarded = habit.xp_reward)
COMPLETED -- uncheck, same day or within editing window --> SCHEDULED_PENDING
SCHEDULED_PENDING -- date closes unfinished --> MISSED
MISSED -- user completes late, within editing window --> COMPLETED
Any record for a date before today is never deleted by habit edit or archive.
```

### user_profiles

| Column | Type | Notes |
|---|---|---|
| user_id | uuid PK FK | |
| player_name | text not null default 'KARTHIK' | |
| total_xp | int not null default 0 | Derived by trigger. |
| level | int not null default 1 | Derived by trigger. |
| current_streak | int not null default 0 | Derived by trigger. |
| longest_streak | int not null default 0 | Derived by trigger. |
| morning_reminder_time | time not null default '08:00' | |
| evening_streak_alert_time | time not null default '20:30' | |
| notifications_enabled | boolean not null default false | |
| timezone | text not null default 'UTC' | **Addition.** IANA zone, used by the scheduler. |
| unlocked_achievements | jsonb not null default '[]' | Trophy IDs. |

### push_subscriptions

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK | |
| device_label | text not null | |
| subscription | jsonb not null | `PushSubscriptionJSON`. |
| created_at | timestamptz not null default now() | |

### notification_log (addition)

Columns: `user_id`, `kind` (`MORNING`, `EVENING`, `HABIT`), `ref_id` (nullable habit ID), `local_date`, `sent_at`. Unique on `(user_id, kind, ref_id, local_date)` with `ref_id` coalesced to a zero UUID for nulls. This table prevents duplicate reminders.

### Row Level Security

- Every table has RLS enabled.
- Policies on `habits`, `daily_records`, `user_profiles`, and `push_subscriptions` use `user_id = auth.uid()` for select, insert, update, and delete.
- `notification_log` has no client policies. Only the service role writes it.
- The `send-reminders` function uses the service role key stored as an Edge Function secret.

### Realtime

`daily_records` and `user_profiles` are added to the `supabase_realtime` publication. The client subscribes with `postgres_changes` filtered by `user_id=eq.<uid>`.

### Triggers

`AFTER INSERT OR UPDATE OR DELETE ON daily_records` runs `recompute_profile(user_id)`. It sets `total_xp` to the sum of `xp_awarded` over `COMPLETED` records. It derives `level` from the level rule, then computes `current_streak` and `longest_streak` from the per-day qualification rule (below). `updated_at` is not required because `user_profiles` changes are propagated through Realtime.

## Domain Rules

- **Scheduled on date D**: the habit is active on D when `start_date <= D`, `archived_on` is null or `D < archived_on`, and the repeat rule matches D.
  - `DAILY`: every day.
  - `SPECIFIC_WEEKDAYS`: weekday of D is in `repeat_days`.
  - `X_DAYS_PER_WEEK`: the week (Monday to Sunday) has exactly `X` scheduled days, chosen by a deterministic order. Implemented as the first `X` days of the week from the habit's `start_date` ordering, so the count per week is always `X`.
  - `CUSTOM`: D's day-of-month is in `repeat_days`.
- **Day status**: if not scheduled, `UNSCHEDULED`. If a record exists, use its status. If D equals today with no record, `SCHEDULED_PENDING`. If D is before today with no record, `MISSED`.
- **Day qualifies for streak**: at least one quest is scheduled that day, and every scheduled quest is `COMPLETED`.
- **Current streak**: consecutive qualifying days ending at today. If today has no qualifying status yet, the streak ends at yesterday and still counts. Today is never counted as missed while the day is open.
- **Consistency**: `completed / scheduled` over the period, with `scheduled` excluding `UNSCHEDULED`. Returns `null` when `scheduled = 0`.
- **Edit and archive**: before a schedule change, `freezePastDays(today)` writes `MISSED` or `COMPLETED` snapshots for all past scheduled dates under the old rule. The new rule applies from today onward.

## Error Handling

| Condition | Behavior |
|---|---|
| Supabase env vars missing | Login screen shows an inline notice and enables Demo Mode only. |
| Auth failure | Show a pixel-styled error message with the provider text. Keep the form values. |
| Network loss during completion | Queue the change locally with a `pending` marker. Retry on reconnect. The `SyncBadge` shows Offline. |
| Realtime channel drops | Reconnect with backoff. Refetch today's records on reconnect. |
| Notification permission denied | Show an inline hint in settings. Disable the push toggle. Do not retry automatically. |
| Push subscription expired (404 or 410) | The Edge Function deletes the row. The client re-subscribes on next launch. |
| Push payload missing or malformed | The service worker uses the default title and body. |
| iOS without Home Screen install | Show an "Add to Home Screen first" hint before permission is requested. |
| Invalid habit input | Validate title (1–60 chars), XP (1–500), repeat rule, and time format before save. |
| Edit on a date outside the editing window | Reject the write with a clear message. Historical snapshots are not changed. |

## Testing Strategy

- **Unit tests (Vitest, example-based)**: domain rules for each repeat type, level boundaries, and streak edge cases such as month and year boundaries. Also UI rendering of the two themes and the mobile and desktop layouts (React Testing Library).
- **Property-based tests (`fast-check`, at least 100 runs each)**: the correctness properties listed below. The domain engine is pure, so these tests run quickly and need no backend.
- **Repository contract tests**: one shared test suite runs against `LocalRepository` and against a Supabase local instance (`supabase start`). Both must pass the same behavior checks.
- **SQL tests (pgTAP)**: RLS isolation between two users, trigger totals, and realtime publication membership.
- **Integration and manual tests**: two-device sync check (phone and laptop), PWA install on Android Chrome and iOS Safari 16.4+, and push delivery with "Send Test Notification".
- **Edge Function tests**: Deno tests for the window logic and the dedupe rule, using a mocked `web-push` sender.
- **Smoke tests**: Lighthouse PWA audit, manifest and service worker registration, and Realtime channel subscription on boot.

## Correctness Properties

A property is a behavior that must hold for every valid input. The properties below cover the domain engine and the scheduler decision logic, which are pure and suitable for `fast-check`. Each property runs at least 100 iterations. UI rendering, timing, and external service behavior are covered by the example, integration, and smoke tests in the Testing Strategy.

### Property 1: Weekday schedule matches the rule

For any Habit with `repeat_type = SPECIFIC_WEEKDAYS`, any `repeat_days` set, and any date D on or after `start_date`, the Habit is scheduled on D if and only if the weekday of D is in `repeat_days`.

**Validates: Requirements 7.4, 9.1**

### Property 2: X-per-week schedule yields exactly X days

For any X in 1 to 7 and any Monday-to-Sunday week that starts on or after `start_date`, the number of scheduled days for a `X_DAYS_PER_WEEK` Habit in that week equals X.

**Validates: Requirements 7.5**

### Property 3: Day status partitions every date

For any Habit, date D, optional Daily_Record, and today's date, `statusFor` returns UNSCHEDULED if and only if D is not scheduled. For scheduled dates, it returns the record's status if a record exists. Without a record it returns SCHEDULED_PENDING when D equals today and MISSED when D is before today. An UNSCHEDULED date never returns SCHEDULED_PENDING or MISSED.

**Validates: Requirements 9.1, 9.2, 9.3, 9.5**

### Property 4: Habit input validation accepts exactly the valid range

For any string title and any integer `xp_reward`, the validator accepts the input if and only if the title has 1 to 60 characters and `xp_reward` is in 1 to 500.

**Validates: Requirements 7.2, 7.3**

### Property 5: Schedule edits never change past dates

For any set of Daily_Records, any Habit, any edit to its schedule or XP applied on today's date, the Day_Status, `habit_title_snapshot`, and `xp_awarded` of every record with a date before today remain identical to their values before the edit.

**Validates: Requirements 8.1, 8.4**

### Property 6: Archiving preserves records and hides future quests

For any Habit archived on date A and any record set, every existing Daily_Record is unchanged after archiving. The Habit's quest is visible for every date before A and hidden for every date on or after A.

**Validates: Requirements 8.2, 10.5**

### Property 7: Records older than 7 days are closed

For any Daily_Record with a date more than 7 Local_Days before today, the write validator rejects any change to its status or `completed_at`.

**Validates: Requirements 8.5**

### Property 8: Total XP is the order-independent sum of completed awards

For any list of Daily_Records, `total_xp` equals the sum of `xp_awarded` over the COMPLETED records. The result is the same for any permutation of the list.

**Validates: Requirements 11.1**

### Property 9: Level lies within its XP band

For any non-negative integer `total_xp`, the level L returned by `levelFromTotalXp` satisfies `cumulative(L) <= total_xp < cumulative(L + 1)`, where `cumulative(L)` is the sum of `xpForLevel(l)` for l from 1 to L-1. The progress value `intoLevel` satisfies `0 <= intoLevel < xpForLevel(L)`.

**Validates: Requirements 11.2, 11.3**

### Property 10: Streak matches a reference model

For any generated sequence of days, each marked as qualifying or not, `computeStreaks` returns the same current and longest values as a naive reference counter. The current streak counts consecutive qualifying days ending at today, or at yesterday when today does not yet qualify.

**Validates: Requirements 11.4, 11.5**

### Property 11: Longest streak bounds the current streak

For any day sequence, `longest >= current >= 0`.

**Validates: Requirements 11.6**

### Property 12: Consistency is a bounded ratio

For any set of Daily_Records and any period, `completed <= scheduled`, and the consistency value is in the range [0, 1] when `scheduled > 0`. It is `null` when `scheduled = 0`.

**Validates: Requirements 13.2, 13.3**

### Property 13: Analytics derive from records only

For any Daily_Records and Habit schedules, the analytics output equals the output recomputed from scratch on the same inputs. Stored counters are not used, so the output does not depend on any prior computation result.

**Validates: Requirements 13.4**

### Property 14: Trophy unlocks match conditions and never revert

For any stats, the unlocked Trophy set equals the set of Trophies whose conditions hold. For any stats change from a state S to a state T, the unlocked set in T is a superset of the unlocked set in S.

**Validates: Requirements 14.1, 14.4**

### Property 15: Reminders fire only when due, enabled, and pending

For any Player settings, scheduler tick time, Habit reminder times, Daily_Records, and `notification_log`, the scheduler sends a reminder only when all of these hold: `notifications_enabled` is true, the local time is within the 5-minute window of the matching time, the reminder condition is met (for the evening alert, at least one incomplete Quest; for a Habit reminder, a SCHEDULED_PENDING Quest), and no matching log row exists. No reminder is sent when `notifications_enabled` is false.

**Validates: Requirements 6.1, 6.2, 6.3, 6.6**

### Property 16: Reminder dispatch is idempotent

For any tick sequence, running the scheduler decision over the sequence once or repeatedly yields the same set of sent reminders. Each `(kind, reference, Local_Day)` triple is sent at most once.

**Validates: Requirements 6.4**

## Requirements Traceability

| Requirement | Design sections |
|---|---|
| R1 Account Access and Demo Mode | QuestRepository, AuthScreen, Error Handling |
| R2 Cross-Device Real-Time Sync | Realtime, SyncBadge, repository subscribe, Error Handling |
| R3 Progressive Web App Installation | Service Worker, Key Decisions |
| R4 Push Notification Delivery | Service Worker, push_subscriptions, Error Handling |
| R5 Reminder Settings | ReminderSettingsModal, user_profiles, QuestRepository.updateReminderSettings |
| R6 Scheduled Reminder Dispatch | Edge Function, notification_log |
| R7 Habit Definition and Scheduling | habits table, Domain Rules, HabitEditorModal |
| R8 Historical Record Preservation | daily_records snapshots, freezePastDays, Triggers |
| R9 Daily Record Status | Status transitions, statusFor |
| R10 Today's Quests | TodayQuests, QuestCard |
| R11 Progression | Triggers, xpForLevel, computeStreaks |
| R12 Calendar and Heatmap | CalendarView, Heatmap |
| R13 Analytics and Lifetime Journey | consistency, AnalyticsView, JourneyView |
| R14 Trophies | unlockedTrophies, TrophiesView |
| R15 Responsive Layout and Theming | AppShell, Theme tokens, Key Decisions |
| R16 Demo Mode Seed Data | LocalRepository seed, Testing Strategy |
