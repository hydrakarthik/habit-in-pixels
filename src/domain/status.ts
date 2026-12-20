import type { DailyRecord, DayStatus, Habit, IsoDate } from './types';
import { isScheduled } from './schedule';

/**
 * Day status of one habit on one date.
 *
 * Rules, in order:
 * 1. A date the habit is not scheduled on is UNSCHEDULED, even if a record exists.
 * 2. A scheduled date with a record returns the record's status.
 * 3. A scheduled date with no record on today returns SCHEDULED_PENDING.
 * 4. A scheduled date with no record before today returns MISSED.
 * 5. A scheduled date with no record after today returns SCHEDULED_PENDING, because the day
 *    has not started and cannot be missed yet. The design does not specify this case.
 *
 * Dates are YYYY-MM-DD strings, so lexical comparison matches calendar order.
 */
export function statusFor(
  habit: Habit,
  date: IsoDate,
  record: DailyRecord | undefined,
  today: IsoDate,
): DayStatus {
  if (!isScheduled(habit, date)) return 'UNSCHEDULED';
  if (record !== undefined) return record.status;
  if (date < today) return 'MISSED';
  return 'SCHEDULED_PENDING';
}
