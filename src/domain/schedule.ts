import type { Habit, IsoDate } from './types';

const MS_PER_DAY = 86_400_000;

/** Day number since 1970-01-01 (UTC) for a YYYY-MM-DD string. No local time zone is involved. */
function toDayNumber(date: IsoDate): number {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / MS_PER_DAY;
}

/** Day-of-month (1 to 31) for a YYYY-MM-DD string. */
function dayOfMonth(date: IsoDate): number {
  return Number(date.slice(8, 10));
}

/** Monday-based weekday index: Monday = 0 ... Sunday = 6. */
function mondayIndex(dayNumber: number): number {
  return (((dayNumber + 3) % 7) + 7) % 7;
}

/** Sunday-based weekday number: Sunday = 0 ... Saturday = 6, matching `repeat_days` for SPECIFIC_WEEKDAYS. */
function sundayWeekday(dayNumber: number): number {
  return (((dayNumber + 4) % 7) + 7) % 7;
}

/**
 * Whether a habit produces a quest on `date`.
 *
 * A habit is active when `start_date <= date` and `archived_on` is null or `date < archived_on`.
 * Within an active habit, the repeat rule decides:
 * - DAILY: every day.
 * - SPECIFIC_WEEKDAYS: the weekday of `date` is in `weekdays`.
 * - X_DAYS_PER_WEEK: each Monday-to-Sunday week schedules the first X days counted from the
 *   weekday of `start_date`, wrapping around the week. Every full week therefore has exactly X days.
 * - CUSTOM: the day-of-month of `date` is in `daysOfMonth`.
 */
export function isScheduled(habit: Habit, date: IsoDate): boolean {
  const dayNumber = toDayNumber(date);

  if (dayNumber < toDayNumber(habit.startDate)) return false;
  if (habit.archivedOn !== null && dayNumber >= toDayNumber(habit.archivedOn)) return false;

  const rule = habit.repeat;
  switch (rule.type) {
    case 'DAILY':
      return true;
    case 'SPECIFIC_WEEKDAYS':
      return rule.weekdays.includes(sundayWeekday(dayNumber));
    case 'X_DAYS_PER_WEEK': {
      const startWeekday = mondayIndex(toDayNumber(habit.startDate));
      const offset = (((mondayIndex(dayNumber) - startWeekday) % 7) + 7) % 7;
      return offset < rule.timesPerWeek;
    }
    case 'CUSTOM':
      return rule.daysOfMonth.includes(dayOfMonth(date));
  }
}
