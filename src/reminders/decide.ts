/**
 * Pure reminder decision logic. No I/O and no clock reads: the caller passes the local date and
 * time of the scheduler tick, and the sent-key set. The Edge Function runs this decision and
 * performs the actual push sends and notification_log inserts.
 */
import type {
  DailyRecord,
  Habit,
  IsoDate,
  ReminderSettings,
  TimeOfDay,
} from '../domain/types';

/** Reminder kinds, matching notification_log.kind. */
export type ReminderKind = 'MORNING' | 'EVENING' | 'HABIT';

/** One reminder that should be sent on this tick. */
export interface PlannedReminder {
  kind: ReminderKind;
  /** Habit ID for HABIT reminders. Null for MORNING and EVENING. */
  refId: string | null;
  localDate: IsoDate;
}

export interface DecideRemindersInput {
  settings: ReminderSettings;
  /** Local date of the tick, YYYY-MM-DD. */
  localDate: IsoDate;
  /** Local time of the tick, HH:MM. */
  localTime: TimeOfDay;
  habits: readonly Habit[];
  /** Records for the player. Only records whose date equals localDate are considered. */
  records: readonly DailyRecord[];
  /** Keys from reminderKey() for reminders already recorded in notification_log. */
  sent: ReadonlySet<string>;
}

/** Length of the window in minutes. A reminder is due when the tick falls in [target, target + 5). */
export const REMINDER_WINDOW_MINUTES = 5;

/** Builds the dedupe key for a (kind, refId, localDate) triple. */
export function reminderKey(kind: ReminderKind, refId: string | null, localDate: IsoDate): string {
  return `${kind}|${refId ?? ''}|${localDate}`;
}

const HH_MM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Parses HH:MM into minutes since local midnight. Throws a RangeError on invalid input. */
export function parseTimeToMinutes(time: TimeOfDay): number {
  const match = HH_MM.exec(time);
  if (!match) {
    throw new RangeError(`Invalid time of day "${time}", expected HH:MM`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Returns the signed number of minutes from `from` to `to`, both HH:MM on the same local day.
 * A positive result means `to` is later than `from`.
 */
export function minutesBetween(from: TimeOfDay, to: TimeOfDay): number {
  return parseTimeToMinutes(to) - parseTimeToMinutes(from);
}

/** True when the tick time falls in the reminder window that starts at `target`. */
function isInWindow(localTime: TimeOfDay, target: TimeOfDay): boolean {
  const elapsed = minutesBetween(target, localTime);
  return elapsed >= 0 && elapsed < REMINDER_WINDOW_MINUTES;
}

/**
 * Decides which reminders to send on this tick.
 *
 * - Returns [] when notifications are disabled.
 * - MORNING: sent when the tick is in the morning window.
 * - EVENING: sent when the tick is in the evening window and at least one record for localDate
 *   is not COMPLETED.
 * - HABIT: sent once per habit whose reminderTime is in the window and that has a
 *   SCHEDULED_PENDING record for localDate.
 * - Any reminder whose key is in `sent` is skipped.
 */
export function decideReminders(input: DecideRemindersInput): PlannedReminder[] {
  const { settings, localDate, localTime, habits, records, sent } = input;
  if (!settings.notificationsEnabled) {
    return [];
  }

  const dayRecords = records.filter((record) => record.date === localDate);
  const planned: PlannedReminder[] = [];

  const push = (kind: ReminderKind, refId: string | null): void => {
    if (!sent.has(reminderKey(kind, refId, localDate))) {
      planned.push({ kind, refId, localDate });
    }
  };

  if (isInWindow(localTime, settings.morningReminderTime)) {
    push('MORNING', null);
  }

  if (
    isInWindow(localTime, settings.eveningStreakAlertTime) &&
    dayRecords.some((record) => record.status !== 'COMPLETED')
  ) {
    push('EVENING', null);
  }

  for (const habit of habits) {
    if (habit.reminderTime === null || !isInWindow(localTime, habit.reminderTime)) {
      continue;
    }
    const isPending = dayRecords.some(
      (record) => record.habitId === habit.id && record.status === 'SCHEDULED_PENDING',
    );
    if (isPending) {
      push('HABIT', habit.id);
    }
  }

  return planned;
}
