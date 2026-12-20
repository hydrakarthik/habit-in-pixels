# Implementation Plan

## Overview

Stack: React 18, TypeScript, Vite, Tailwind CSS, vite-plugin-pwa (injectManifest), @supabase/supabase-js, Vitest, and fast-check (100+ runs per property). The server uses Supabase Postgres, RLS, triggers, and a Deno Edge Function.

## Tasks

- [x] 1. Project foundation and tooling
  - [x] 1.1 Scaffold the Vite React TypeScript app with Tailwind, Vitest, fast-check, vite-plugin-pwa, and @supabase/supabase-js
    - _Requirements: 3.1, 3.2_
  - [x] 1.2 Define shared domain and data types (Habit, DailyRecord, DayStatus, RepeatRule, Profile) in src/domain/types.ts and src/data/schema.ts
    - _Requirements: 7.1, 8.4, 9.1_
  - [x] 1.3 Add light and dark theme tokens and load the pixel and sans-serif fonts
    - _Requirements: 15.3, 15.4, 15.5_

- [ ] 2. Domain engine (pure TypeScript)
  - [x] 2.1 Implement isScheduled for DAILY, SPECIFIC_WEEKDAYS, X_DAYS_PER_WEEK, and CUSTOM rules
    - _Requirements: 7.4, 7.5, 9.1_
  - [x] 2.2 Write property test for weekday schedule matching (Property 1)
    - **Property 1: Weekday schedule matches the rule**
    - _Requirements: 7.4, 9.1_
  - [x] 2.3 Write property test for X-per-week schedule count (Property 2)
    - **Property 2: X-per-week schedule yields exactly X days**
    - _Requirements: 7.5_
  - [x] 2.4 Implement statusFor returning UNSCHEDULED, SCHEDULED_PENDING, COMPLETED, or MISSED
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_
  - [ ] 2.5 Write property test for day status partition (Property 3)
    - **Property 3: Day status partitions every date**
    - _Requirements: 9.1, 9.2, 9.3, 9.5_
  - [x] 2.6 Implement Habit input validator for title length and xp_reward range
    - _Requirements: 7.2, 7.3_
  - [x] 2.7 Write property test for Habit input validation (Property 4)
    - **Property 4: Habit input validation accepts exactly the valid range**
    - _Requirements: 7.2, 7.3_
  - [x] 2.8 Implement xpForLevel and levelFromTotalXp returning level and intoLevel
    - _Requirements: 11.2, 11.3_
  - [x] 2.9 Write property test for level XP band (Property 9)
    - **Property 9: Level lies within its XP band**
    - _Requirements: 11.2, 11.3_
  - [x] 2.10 Implement total XP as the sum of xp_awarded over COMPLETED records
    - _Requirements: 11.1_
  - [ ] 2.11 Write property test for order-independent total XP (Property 8)
    - **Property 8: Total XP is the order-independent sum of completed awards**
    - _Requirements: 11.1_
  - [x] 2.12 Implement computeStreaks with qualifying-day rule and yesterday carry-over
    - _Requirements: 11.4, 11.5_
  - [x] 2.13 Write property test for streak reference model (Property 10)
    - **Property 10: Streak matches a reference model**
    - _Requirements: 11.4, 11.5_
  - [x] 2.14 Write property test for longest streak bounding current streak (Property 11)
    - **Property 11: Longest streak bounds the current streak**
    - _Requirements: 11.6_
  - [x] 2.15 Implement consistency and per-period analytics computed from records and schedules
    - _Requirements: 13.2, 13.3, 13.4_
  - [x] 2.16 Write property test for consistency bounds (Property 12)
    - **Property 12: Consistency is a bounded ratio**
    - _Requirements: 13.2, 13.3_
  - [x] 2.17 Write property test for analytics deriving from records only (Property 13)
    - **Property 13: Analytics derive from records only**
    - _Requirements: 13.4_
  - [x] 2.18 Implement trophy conditions and unlockedTrophies
    - _Requirements: 14.1, 14.2_
  - [x] 2.19 Write property test for trophy unlock matching and monotonicity (Property 14)
    - **Property 14: Trophy unlocks match conditions and never revert**
    - _Requirements: 14.1, 14.4_
  - [ ] 2.20 Implement freezePastDays, archive rules, and the 7-day closed-day check
    - _Requirements: 8.1, 8.2, 8.5_
  - [ ] 2.21 Write property test for schedule edits leaving past dates unchanged (Property 5)
    - **Property 5: Schedule edits never change past dates**
    - _Requirements: 8.1, 8.4_
  - [ ] 2.22 Write property test for archiving preserving records and hiding future quests (Property 6)
    - **Property 6: Archiving preserves records and hides future quests**
    - _Requirements: 8.2, 10.5_
  - [ ] 2.23 Write property test for closed days rejecting changes (Property 7)
    - **Property 7: Records older than 7 days are closed**
    - _Requirements: 8.5_
  - [ ] 2.24 Checkpoint: all domain property and example tests pass

- [ ] 3. Reminder decision logic
  - [x] 3.1 Implement pure decideReminders over settings, local time, habits, records, and notification log
    - _Requirements: 6.1, 6.2, 6.3, 6.6_
  - [ ] 3.2 Write property test for reminders firing only when due, enabled, and pending (Property 15)
    - **Property 15: Reminders fire only when due, enabled, and pending**
    - _Requirements: 6.1, 6.2, 6.3, 6.6_
  - [ ] 3.3 Write property test for idempotent reminder dispatch (Property 16)
    - **Property 16: Reminder dispatch is idempotent**
    - _Requirements: 6.4_

- [ ] 4. Database schema and security
  - [x] 4.1 Write supabase-schema.sql with enums, tables, constraints, indexes, and notification_log
    - _Requirements: 7.1, 8.3, 8.4_
  - [x] 4.2 Add RLS policies so each user reads and writes only their own rows
    - _Requirements: 1.1, 2.1_
  - [x] 4.3 Add the recompute_profile trigger on daily_records and add the tables to the supabase_realtime publication
    - _Requirements: 2.1, 11.1, 11.6_
  - [ ] 4.4 Write pgTAP tests for RLS isolation and trigger totals
    - _Requirements: 2.1, 11.1_

- [ ] 5. Repositories
  - [x] 5.1 Implement LocalRepository with LocalStorage persistence behind the QuestRepository interface
    - _Requirements: 1.4, 8.3_
  - [x] 5.2 Generate 90 days of seed data for KARTHIK at Level 12 with an 8-day streak
    - _Requirements: 16.1, 16.2, 16.3_
  - [ ] 5.3 Implement SupabaseRepository for auth and habit and record CRUD
    - _Requirements: 1.1, 1.2, 1.5, 7.1_
  - [ ] 5.4 Implement the Realtime subscription and the offline completion queue
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
  - [ ] 5.5 Implement freezePastDays and archiveHabit in both adapters
    - _Requirements: 8.1, 8.2_
  - [ ] 5.6 Write shared contract tests that both adapters must pass
    - _Requirements: 1.4, 2.3_
  - [ ] 5.7 Checkpoint: repository layer builds and seed data loads

- [ ] 6. Auth and PWA
  - [x] 6.1 Build the pixel-styled AuthScreen with sign-in, sign-up, missing-key notice, and Demo Mode button
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_
  - [x] 6.2 Write sw.ts with precaching, push handler, and notificationclick handler
    - _Requirements: 3.3, 4.3, 4.4, 4.5_
  - [x] 6.3 Configure the manifest (display standalone, name "Life Quest") and pixel icons in vite-plugin-pwa injectManifest mode
    - _Requirements: 3.1, 3.2_
  - [x] 6.4 Show the iOS "Add to Home Screen" hint before permission is requested
    - _Requirements: 3.4_
  - [ ] 6.5 Implement the push subscription manager for permission, PushManager.subscribe with VAPID, and saving to push_subscriptions
    - _Requirements: 4.1, 4.2, 4.6_

- [x] 7. UI shell and theming
  - [x] 7.1 Build AppShell with the mobile layout below 768 px and the desktop layout at 768 px and above
    - _Requirements: 15.1, 15.2_
  - [x] 7.2 Add the Light and Dark theme toggle with persistence
    - _Requirements: 15.3_
  - [x] 7.3 Build pixel components for icons, segmented XP bars, and wood or parchment frames
    - _Requirements: 15.4, 15.5_
  - [x] 7.4 Build PlayerCard and SyncBadge
    - _Requirements: 2.5, 11.3_

- [x] 8. Today's quests
  - [x] 8.1 Build TodayQuests with the date switcher and status display
    - _Requirements: 9.2, 9.3, 9.5, 10.1, 10.3_
  - [x] 8.2 Add the checkbox animation and floating +XP feedback
    - _Requirements: 2.3, 9.4, 10.2_
  - [x] 8.3 Build HabitEditorModal with validation, icon picker, repeat rules, reminder time, and archive action
    - _Requirements: 5.3, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 10.4_

- [x] 9. Calendar, analytics, and trophies
  - [x] 9.1 Build the 365-day pixel contribution heatmap
    - _Requirements: 12.1_
  - [x] 9.2 Build the monthly calendar with day snapshot and empty state
    - _Requirements: 12.2, 12.3, 12.4_
  - [x] 9.3 Build analytics period tabs and summary metrics
    - _Requirements: 13.1, 13.2, 13.3_
  - [x] 9.4 Build the Lifetime Journey and Trophies views with locked silhouettes
    - _Requirements: 13.1, 14.3_

- [ ] 10. Reminder settings
  - [x] 10.1 Build ReminderSettingsModal for morning briefing, evening alert, and timezone
    - _Requirements: 5.1, 5.2, 5.6_
  - [ ] 10.2 Implement "Send Test Notification" with server push when subscribed and local push otherwise
    - _Requirements: 5.4, 5.5_
  - [x] 10.3 Wire the notification bell and open the Today view from the ?view=today URL
    - _Requirements: 4.5, 15.1, 15.2_

- [ ] 11. Reminder scheduler
  - [ ] 11.1 Implement supabase/functions/send-reminders/index.ts using decideReminders, web-push, and VAPID secrets
    - _Requirements: 6.1, 6.2, 6.3, 6.5, 6.6_
  - [ ] 11.2 Schedule the function every 5 minutes with pg_cron
    - _Requirements: 6.1, 6.2, 6.3_
  - [ ] 11.3 Write Deno tests for the window logic and dedupe rule
    - _Requirements: 6.4_

- [ ] 12. Final verification
  - [ ] 12.1 Verify two-device sync by checking a quest on a phone and confirming the laptop updates
    - _Requirements: 2.2_
  - [ ] 12.2 Walk through Demo Mode to confirm heatmap, analytics, trophies, and test notifications
    - _Requirements: 16.1, 16.2, 16.3_
  - [ ] 12.3 Confirm PWA installs on Android and iOS and run a Lighthouse PWA audit
    - _Requirements: 3.1, 3.2, 3.3_
  - [ ] 12.4 Checkpoint: all required tests pass and every requirement has a verified task

## Notes

- Tasks marked `*` are optional test work. Required tasks cover all 16 correctness properties and every requirement.
- Property tests use fast-check with at least 100 runs and sit next to the domain module they test.
- Do not start implementation until the spec is approved and a run option is chosen.

## Task Dependency Graph

```json
{
"waves": [
  { "id": 0, "tasks": ["1.1"] },
  { "id": 1, "tasks": ["1.2", "1.3", "4.1", "6.2", "6.3"] },
  { "id": 2, "tasks": ["2.1", "2.6", "2.8", "2.10", "3.1", "4.2", "4.3", "5.1", "6.4", "7.1", "7.3"] },
  { "id": 3, "tasks": ["2.2", "2.3", "2.4", "2.7", "2.9", "2.11", "3.2", "3.3", "4.4", "5.3", "7.2", "11.1"] },
  { "id": 4, "tasks": ["2.5", "2.12", "2.15", "2.20", "5.2", "5.4", "6.1", "6.5", "8.1", "9.2", "11.2", "11.3"] },
  { "id": 5, "tasks": ["2.13", "2.14", "2.16", "2.17", "2.18", "2.21", "2.22", "2.23", "5.5", "7.4", "8.2", "8.3", "9.1", "9.3", "10.1"] },
  { "id": 6, "tasks": ["2.19", "5.6", "5.7", "9.4", "10.2", "10.3", "12.1"] },
  { "id": 7, "tasks": ["2.24", "12.2", "12.3"] },
  { "id": 8, "tasks": ["12.4"] }
]
}
```
  