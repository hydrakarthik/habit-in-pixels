/**
 * Shared domain types. Pure type definitions; the domain engine and repositories import from here.
 * Database column names are mapped to these camelCase shapes in src/data/schema.ts.
 */

/** Calendar date in the player's local time zone, formatted YYYY-MM-DD. */
export type IsoDate = string;

/** Time of day formatted HH:MM (24-hour), in the player's local time zone. */
export type TimeOfDay = string;

/** Schedule type of a habit (SQL enum `repeat_type`). */
export type RepeatType = 'DAILY' | 'SPECIFIC_WEEKDAYS' | 'X_DAYS_PER_WEEK' | 'CUSTOM';

/**
 * Schedule of a habit. Each variant carries the data its rule needs.
 * - DAILY: every day from start_date.
 * - SPECIFIC_WEEKDAYS: `weekdays` holds weekday numbers 0 (Sunday) to 6 (Saturday).
 * - X_DAYS_PER_WEEK: `timesPerWeek` is X, from 1 to 7.
 * - CUSTOM: `daysOfMonth` holds day-of-month numbers 1 to 31.
 */
export type RepeatRule =
  | { type: 'DAILY' }
  | { type: 'SPECIFIC_WEEKDAYS'; weekdays: number[] }
  | { type: 'X_DAYS_PER_WEEK'; timesPerWeek: number }
  | { type: 'CUSTOM'; daysOfMonth: number[] };

/** Status of one habit on one date (SQL enum `day_status`). */
export type DayStatus = 'UNSCHEDULED' | 'SCHEDULED_PENDING' | 'COMPLETED' | 'MISSED';

/** Statuses that are stored in daily_records. UNSCHEDULED is derived when no row exists. */
export type RecordStatus = Exclude<DayStatus, 'UNSCHEDULED'>;

export interface Habit {
  id: string;
  userId: string;
  title: string;
  /** Pixel icon key, such as 'dumbbell', 'droplet', 'book', 'flame', or 'lotus'. */
  icon: string;
  xpReward: number;
  startDate: IsoDate;
  repeat: RepeatRule;
  reminderTime: TimeOfDay | null;
  isArchived: boolean;
  /** First date on which the habit no longer produces quests. */
  archivedOn: IsoDate | null;
  createdAt: string;
}

/** Fields the player supplies when creating or editing a habit. */
export interface HabitInput {
  title: string;
  icon: string;
  xpReward: number;
  startDate: IsoDate;
  repeat: RepeatRule;
  reminderTime: TimeOfDay | null;
}

/** Immutable outcome of one habit on one date. Snapshot fields are fixed at write time. */
export interface DailyRecord {
  id: string;
  userId: string;
  date: IsoDate;
  habitId: string;
  status: RecordStatus;
  completedAt: string | null;
  habitTitleSnapshot: string;
  xpAwarded: number;
}

export interface ReminderSettings {
  notificationsEnabled: boolean;
  morningReminderTime: TimeOfDay;
  eveningStreakAlertTime: TimeOfDay;
  /** IANA time zone, such as 'Asia/Kolkata'. */
  timezone: string;
}

export interface UserProfile extends ReminderSettings {
  userId: string;
  playerName: string;
  totalXp: number;
  level: number;
  currentStreak: number;
  longestStreak: number;
  /** Trophy IDs that have been unlocked. */
  unlockedAchievements: string[];
}

export interface LevelInfo {
  level: number;
  /** XP earned inside the current level. */
  intoLevel: number;
  /** XP needed to finish the current level. */
  requiredForLevel: number;
}
