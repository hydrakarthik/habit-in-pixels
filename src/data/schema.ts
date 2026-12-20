/**
 * Row types that mirror the tables in supabase-schema.sql. Column names stay in snake_case,
 * so these types match what PostgREST and Realtime return. Map them to the domain types in
 * src/domain/types.ts at the repository boundary.
 */
import type { DayStatus, RepeatType, TimeOfDay } from '../domain/types';

export type RepeatTypeRow = RepeatType;
export type DayStatusRow = DayStatus;

/** Row of `habits`. */
export interface HabitRow {
  id: string;
  user_id: string;
  title: string;
  icon: string;
  xp_reward: number;
  start_date: string;
  repeat_type: RepeatTypeRow;
  /**
   * Meaning depends on repeat_type: weekday numbers 0 to 6 for SPECIFIC_WEEKDAYS,
   * the count per week for X_DAYS_PER_WEEK, and day-of-month numbers for CUSTOM. Empty for DAILY.
   */
  repeat_days: number[];
  reminder_time: TimeOfDay | null;
  is_archived: boolean;
  /** Added beyond the brief. The habit produces no quests on or after this date. */
  archived_on: string | null;
  created_at: string;
}

/** Insert payload for `habits`. Server defaults fill the omitted columns. */
export type HabitInsertRow = Omit<HabitRow, 'id' | 'created_at'> & {
  id?: string;
  created_at?: string;
};

/** Row of `daily_records`. */
export interface DailyRecordRow {
  id: string;
  user_id: string;
  /** Local date, YYYY-MM-DD. */
  date: string;
  habit_id: string;
  /** Stored values are SCHEDULED_PENDING, COMPLETED, or MISSED. The enum also allows UNSCHEDULED. */
  status: DayStatusRow;
  completed_at: string | null;
  /** Added beyond the brief. Habit title at write time. */
  habit_title_snapshot: string;
  /** Added beyond the brief. XP fixed at write time. */
  xp_awarded: number;
}

/** Row of `user_profiles`. total_xp, level, and the streak columns are maintained by the trigger. */
export interface UserProfileRow {
  user_id: string;
  player_name: string;
  total_xp: number;
  level: number;
  current_streak: number;
  longest_streak: number;
  morning_reminder_time: TimeOfDay;
  evening_streak_alert_time: TimeOfDay;
  notifications_enabled: boolean;
  /** Added beyond the brief. IANA time zone used by the scheduler. */
  timezone: string;
  /** Trophy IDs. */
  unlocked_achievements: string[];
}

/** Browser PushSubscription serialized with toJSON(). */
export interface PushSubscriptionJsonRow {
  endpoint: string;
  expirationTime: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

/** Row of `push_subscriptions`. */
export interface PushSubscriptionRow {
  id: string;
  user_id: string;
  device_label: string;
  subscription: PushSubscriptionJsonRow;
  created_at: string;
}

export type NotificationKind = 'MORNING' | 'EVENING' | 'HABIT';

/**
 * Row of `notification_log`. Server-only table with no client RLS policies.
 * ref_id is null for MORNING and EVENING. The unique index stores null as a zero UUID.
 */
export interface NotificationLogRow {
  user_id: string;
  kind: NotificationKind;
  ref_id: string | null;
  /** Local date, YYYY-MM-DD. */
  local_date: string;
  sent_at: string;
}
