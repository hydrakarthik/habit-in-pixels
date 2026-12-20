# Requirements Document

## Introduction

LIFE QUEST: The Habit Tracking RPG (project name: Habit in Pixels) is a responsive web and mobile application. Players track daily habits as quests, earn XP, level up, and keep streaks. The app syncs between a phone and a laptop in real time, installs to a home screen as a Progressive Web App (PWA), and sends push notifications and daily quest reminders. The visual style blends a clean modern dashboard with a cozy 16-bit pixel-art RPG theme in light and dark modes.

## Glossary

- **App**: The LIFE QUEST web application, including its PWA shell.
- **Player**: An authenticated or demo user who tracks habits in the App.
- **Habit**: A recurring quest definition with a title, icon, XP reward, repeat rule, and optional reminder time.
- **Quest**: A Habit scheduled on a specific date.
- **Daily_Record**: The stored outcome of one Habit on one date.
- **Day_Status**: One of UNSCHEDULED, SCHEDULED_PENDING, COMPLETED, or MISSED.
- **Profile**: The Player's totals, which include XP, level, streaks, reminder settings, and unlocked trophies.
- **Repeat_Rule**: The schedule for a Habit: DAILY, SPECIFIC_WEEKDAYS, X_DAYS_PER_WEEK, or CUSTOM.
- **Demo_Mode**: A mode that stores all data in browser LocalStorage and needs no backend.
- **Cloud_Mode**: A mode that stores data in Supabase and syncs it across devices.
- **Sync_Service**: The Supabase Realtime subscription that pushes Daily_Record and Profile changes to open devices.
- **Push_Subscription**: A device's Web Push endpoint and keys, stored in the push_subscriptions table.
- **Push_Service**: The browser push delivery service reached through a Push_Subscription.
- **Service_Worker**: The custom `sw.ts` worker that handles precaching, push events, and notification clicks.
- **Reminder_Scheduler**: The Supabase Edge Function `send-reminders` that dispatches time-based notifications.
- **Local_Day**: A calendar date in the Player's IANA time zone.
- **Streak**: The count of consecutive Local_Days, ending today or yesterday, where every scheduled Quest is COMPLETED.
- **Trophy**: A pixel badge unlocked by a defined achievement condition.

## Requirements

### Requirement 1: Account Access and Demo Mode

**User Story:** As a Player, I want to sign up, sign in, or try the App without an account, so that I can start tracking right away.

#### Acceptance Criteria

1. WHEN the Player submits a valid email and password on the sign-up form, THE App SHALL create a Cloud_Mode account and open the dashboard.
2. WHEN the Player submits valid credentials on the sign-in form, THE App SHALL authenticate the Player with Supabase Auth and open the dashboard.
3. IF `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` is missing, THEN THE App SHALL show a notice on the login screen and offer only Demo_Mode.
4. WHEN the Player selects "Try Demo Mode", THE App SHALL open Demo_Mode and store all data in LocalStorage.
5. IF authentication fails, THEN THE App SHALL show the error message and keep the entered email address.

### Requirement 2: Cross-Device Real-Time Sync

**User Story:** As a Player, I want a quest I check off on my phone to update my open laptop dashboard, so that both devices always show the same state.

#### Acceptance Criteria

1. WHILE the Player is signed in to Cloud_Mode, THE Sync_Service SHALL subscribe to `daily_records` and `user_profiles` changes filtered to the Player's user_id.
2. WHEN a Daily_Record or Profile change is received from another device, THE App SHALL update the visible state within 2 seconds without a page reload.
3. WHEN the Player completes or uncompletes a Quest, THE App SHALL write the change to Supabase and show the new state after the write succeeds.
4. IF the network connection is lost, THEN THE App SHALL queue completion changes locally, show the Offline status in the SyncBadge, and send the queued changes when the connection returns.
5. WHILE the Sync_Service is connected, THE SyncBadge SHALL display the Live status.

### Requirement 3: Progressive Web App Installation

**User Story:** As a Player, I want to install LIFE QUEST on my home screen, so that it opens like a native app.

#### Acceptance Criteria

1. THE App SHALL provide a web app manifest with `display` set to `standalone`, the app name "Life Quest", and pixel app icons at 192 and 512 pixels.
2. THE App SHALL build its Service_Worker from `sw.ts` using the `injectManifest` strategy of `vite-plugin-pwa`.
3. WHEN the Player opens the App while offline after a first visit, THE Service_Worker SHALL serve the app shell from its precache.
4. WHERE the browser is iOS Safari and the App is not running as an installed Home Screen app, THE App SHALL show a hint to add the App to the Home Screen before it requests notification permission.

### Requirement 4: Push Notification Delivery

**User Story:** As a Player, I want native notifications on my phone and laptop, so that I see quest reminders even when the App is closed.

#### Acceptance Criteria

1. WHEN the Player taps "Enable Notifications", THE App SHALL call `Notification.requestPermission()` and, if the permission is granted, subscribe the device with `PushManager.subscribe()` using `VITE_VAPID_PUBLIC_KEY`.
2. WHEN a Push_Subscription is created, THE App SHALL save its JSON in the push_subscriptions table with a device label.
3. WHEN the Service_Worker receives a `push` event, THE Service_Worker SHALL display a native notification with the title and body from the payload.
4. IF the `push` payload is missing or cannot be parsed, THEN THE Service_Worker SHALL display a default pixel-styled notification.
5. WHEN the Player taps a notification, THE Service_Worker SHALL focus an open App window or open a new one at `/?view=today`.
6. IF notification permission is denied, THEN THE App SHALL disable the push toggle and show a hint on how to re-enable permission in browser settings.

### Requirement 5: Reminder Settings

**User Story:** As a Player, I want to control when I get reminders, so that they fit my routine.

#### Acceptance Criteria

1. WHEN the Player enables the Morning Quest Briefing, THE App SHALL save `notifications_enabled = true` and the chosen `morning_reminder_time`, which defaults to 08:00.
2. WHEN the Player enables the Evening Streak-Saver Alert, THE App SHALL save the chosen `evening_streak_alert_time`, which defaults to 20:30.
3. WHEN the Player sets a `reminder_time` on a Habit, THE App SHALL store that time with the Habit.
4. WHEN the Player taps "Send Test Notification", THE App SHALL show a sample notification on the current device within 5 seconds.
5. IF the Player has no Push_Subscription on the current device, THEN THE App SHALL show the test notification through the Service_Worker without a server call and label it as local.
6. WHEN the Player saves reminder settings, THE App SHALL store the Player's IANA time zone in `user_profiles.timezone`.

### Requirement 6: Scheduled Reminder Dispatch

**User Story:** As a Player, I want reminders to arrive on time without duplicates, so that I stay on track without spam.

#### Acceptance Criteria

1. WHEN the scheduler runs and the current local time in the Player's time zone falls within the 5-minute window of `morning_reminder_time`, THE Reminder_Scheduler SHALL send one "Daily Quests Ready" push to each Push_Subscription of that Player.
2. WHEN the scheduler runs and the current local time in the Player's time zone falls within the 5-minute window of `evening_streak_alert_time` and the Player has at least one incomplete Quest for that Local_Day, THE Reminder_Scheduler SHALL send one "Streak Alert" push to each Push_Subscription of that Player.
3. WHEN a Habit with a `reminder_time` has a SCHEDULED_PENDING Quest for the Local_Day and the current time is within the 5-minute window of that `reminder_time`, THE Reminder_Scheduler SHALL send one Habit reminder push.
4. THE Reminder_Scheduler SHALL record each sent reminder in `notification_log` and SHALL NOT send a second reminder with the same kind, reference, and Local_Day.
5. IF a Push_Service responds with status 404 or 410, THEN THE Reminder_Scheduler SHALL delete that Push_Subscription.
6. WHILE `notifications_enabled` is false for a Player, THE Reminder_Scheduler SHALL NOT send any push to that Player.

### Requirement 7: Habit Definition and Scheduling

**User Story:** As a Player, I want to create, edit, and archive habits with flexible schedules, so that the quest list matches my life.

#### Acceptance Criteria

1. WHEN the Player submits a new Habit, THE App SHALL save the title, icon, `xp_reward`, `start_date`, Repeat_Rule, and optional `reminder_time`.
2. IF the title is empty or longer than 60 characters, THEN THE App SHALL reject the save and show a field error.
3. IF `xp_reward` is outside the range 1 to 500, THEN THE App SHALL reject the save and show a field error.
4. WHERE the Repeat_Rule is SPECIFIC_WEEKDAYS, THE App SHALL schedule the Habit on the weekdays listed in `repeat_days`.
5. WHERE the Repeat_Rule is X_DAYS_PER_WEEK, THE App SHALL schedule the Habit on exactly X days in each Monday-to-Sunday week.
6. THE App SHALL allow an unlimited number of active Habits per Player.

### Requirement 8: Historical Record Preservation

**User Story:** As a Player, I want my past progress to stay accurate when I edit or archive a habit, so that my history is never rewritten.

#### Acceptance Criteria

1. WHEN the Player edits a Habit's schedule or XP, THE App SHALL first freeze all Daily_Records for dates before the Local_Day with their current values, and the new rule SHALL apply only from the Local_Day onward.
2. WHEN the Player archives a Habit, THE App SHALL set `is_archived` to true and `archived_on` to the Local_Day, and SHALL keep every existing Daily_Record unchanged.
3. THE App SHALL NOT hard-delete a Habit or any Daily_Record that has a row referencing the Habit.
4. WHEN a Daily_Record is written, THE App SHALL store `habit_title_snapshot` and `xp_awarded` so that later Habit edits do not change the record's title or XP.
5. IF a Player tries to change a Daily_Record for a date older than 7 Local_Days, THEN THE App SHALL reject the change and show a message that the day is closed.

### Requirement 9: Daily Record Status

**User Story:** As a Player, I want each day to show clearly whether a quest was not scheduled, still pending, completed, or missed, so that I understand my progress.

#### Acceptance Criteria

1. THE App SHALL derive Day_Status UNSCHEDULED for a Habit on any date where its Repeat_Rule does not apply.
2. WHILE the Local_Day equals the current date, THE App SHALL show a scheduled Quest without a completion record as SCHEDULED_PENDING.
3. WHEN the Local_Day has passed and a scheduled Quest has no completion, THE App SHALL show that Quest as MISSED.
4. WHEN the Player completes a scheduled Quest, THE App SHALL set its Day_Status to COMPLETED and set `completed_at` to the completion time.
5. THE App SHALL NOT display a Day_Status for a Quest that is UNSCHEDULED as either pending or missed.

### Requirement 10: Today's Quests

**User Story:** As a Player, I want a clear checklist for today with satisfying feedback, so that completing quests feels rewarding.

#### Acceptance Criteria

1. THE App SHALL show each active Quest for the selected date as a card with a pixel icon, the habit title, an XP badge such as "+50 XP", and a reminder time badge when `reminder_time` is set.
2. WHEN the Player checks a Quest card, THE App SHALL play the checkbox animation and show floating "+XP" feedback with the awarded amount.
3. THE App SHALL provide a date switcher that shows the Quests and Day_Status for any past or current date.
4. WHEN the Player taps "+ Add New Quest", THE App SHALL open the Habit editor with the icon picker, Repeat_Rule options, XP value, and optional reminder time.
5. WHERE a Quest is archived, THE App SHALL hide it from dates on or after `archived_on` and keep it visible on earlier dates.

### Requirement 11: Progression

**User Story:** As a Player, I want XP, levels, and streaks to update correctly, so that my progress reflects what I actually completed.

#### Acceptance Criteria

1. THE App SHALL compute `total_xp` as the sum of `xp_awarded` over all COMPLETED Daily_Records.
2. THE App SHALL compute the XP required to finish level L as `100 * L + 300`.
3. WHEN `total_xp` changes, THE App SHALL set `level` to the highest level L whose cumulative XP requirement is less than or equal to `total_xp`, and SHALL show progress within that level.
4. A Local_Day qualifies for a Streak when at least one Quest is scheduled that day and every scheduled Quest is COMPLETED.
5. WHILE the Local_Day has not yet produced a qualifying day, THE App SHALL keep the current Streak counted through yesterday.
6. THE App SHALL store `current_streak` and `longest_streak` in the Profile, and `longest_streak` SHALL be greater than or equal to `current_streak`.

### Requirement 12: Calendar and Heatmap

**User Story:** As a Player, I want a yearly heatmap and a monthly calendar, so that I can see patterns and inspect any day.

#### Acceptance Criteria

1. THE App SHALL render a pixel-style contribution heatmap covering the last 365 Local_Days, with each cell's intensity set by the day's completion ratio.
2. THE App SHALL render a monthly calendar that lets the Player move between months.
3. WHEN the Player clicks a date in the calendar, THE App SHALL show the scheduled, completed, and missed Quests for that date.
4. WHEN a date has no scheduled Quests, THE App SHALL show an empty-state message instead of a completion ratio.

### Requirement 13: Analytics and Lifetime Journey

**User Story:** As a Player, I want consistency figures over several time ranges, so that I can judge my long-term performance.

#### Acceptance Criteria

1. THE App SHALL provide period tabs for Daily, Weekly (7D), Monthly, Quarterly (3M), 6-Month, Annual, and Lifetime.
2. WHEN the Player selects a period, THE App SHALL show consistency as `COMPLETED / SCHEDULED` as a percentage, the total Quests cleared, the best Habit by completion ratio, and the longest Streak.
3. IF no Quests are scheduled in the selected period, THEN THE App SHALL show "No data yet" instead of a percentage.
4. THE App SHALL compute consistency values from Daily_Records and Habit schedules only, without using stored rollup counters.

### Requirement 14: Trophies

**User Story:** As a Player, I want pixel trophies that unlock automatically, so that milestones feel earned.

#### Acceptance Criteria

1. WHEN a Player's stats meet a Trophy's condition, THE App SHALL add that Trophy to `unlocked_achievements`.
2. THE App SHALL include at least these Trophies: "7-Day Flame" (7-day Streak), "100 Quests Cleared" (100 COMPLETED Daily_Records), "90% Monthly Consistency" (at least 90% consistency in a calendar month), and "Hydration Hero" (a Habit with a water icon completed on 30 Local_Days).
3. THE App SHALL show unlocked Trophies in full color and locked Trophies as silhouettes.
4. THE App SHALL NOT remove an unlocked Trophy when a Daily_Record is later changed.

### Requirement 15: Responsive Layout and Theming

**User Story:** As a Player, I want the App to fit my phone or laptop and switch between light and dark themes, so that it is comfortable to use anywhere.

#### Acceptance Criteria

1. WHILE the viewport width is less than 768 pixels, THE App SHALL show a compact header with the title, notification bell, theme toggle, and sync badge, plus a fixed bottom tab bar with Quests, Calendar, Stats, and Journey.
2. WHILE the viewport width is 768 pixels or more, THE App SHALL show a top navigation bar with Dashboard, Quests, Calendar, Lifetime Journey, Trophies, the notification bell, theme toggle, and account and sync status, plus a split dashboard with a sidebar and main panel.
3. WHEN the Player activates the theme toggle, THE App SHALL switch between Cozy Light Mode, which is the default, and Midnight Tavern Dark Mode, and SHALL persist the choice.
4. THE App SHALL use the palette tokens defined for each theme: parchment `#F5EEDB`, cream cards `#FBF7EC`, oak frames `#6B4423`, forest green `#4CAF50`, and espresso text `#2C1E16` in light mode, and background `#1A1614`, walnut cards `#26201D`, bronze borders `#8C6239`, emerald and amber bars `#52D681` and `#FFB74D`, and cream text `#EFE6D5` in dark mode.
5. THE App SHALL use a pixel font for headers, level badges, and XP numbers, and a sans-serif font for quest titles, analytics, and forms.

### Requirement 16: Demo Mode Seed Data

**User Story:** As a Player trying the App, I want realistic sample data ready on first launch, so that every screen and test notification works immediately.

#### Acceptance Criteria

1. WHEN Demo_Mode is opened for the first time, THE App SHALL seed the player name "KARTHIK" at Level 12 with 1,250 of 1,500 XP and an 8-day Streak.
2. THE App SHALL seed five active daily Habits: Gym (+50 XP), Drink 3L Water (+20 XP), Study AI/ML (+40 XP), Read 10 Pages (+20 XP), and Meditation (+30 XP).
3. THE App SHALL seed 90 Local_Days of historical Daily_Records so that the heatmap, analytics, and Trophies show data without user input.
