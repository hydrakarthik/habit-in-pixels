import { dateRange } from './dates';
import { statusFor } from './status';
import type { DailyRecord, Habit, IsoDate } from './types';

/** One day in a streak sequence. Days must be in ascending date order, with the last day being today. */
export interface DayOutcome {
  date: IsoDate;
  /** At least one quest was scheduled and every scheduled quest was COMPLETED. */
  qualifies: boolean;
}

/**
 * Current and longest streak over an ascending day sequence ending at today.
 * The current streak ends at today, or at yesterday when today does not qualify yet.
 */
export function computeStreaks(days: readonly DayOutcome[]): { current: number; longest: number } {
  let longest = 0;
  let run = 0;
  for (const day of days) {
    run = day.qualifies ? run + 1 : 0;
    if (run > longest) longest = run;
  }

  let current = 0;
  let i = days.length - 1;
  if (i >= 0 && !days[i].qualifies) i -= 1; // today still open
  while (i >= 0 && days[i].qualifies) {
    current += 1;
    i -= 1;
  }
  return { current, longest: Math.max(longest, current) };
}

/** Indexes records by `habitId|date` for quick lookup. */
export function indexRecords(records: readonly DailyRecord[]): Map<string, DailyRecord> {
  const map = new Map<string, DailyRecord>();
  for (const r of records) map.set(`${r.habitId}|${r.date}`, r);
  return map;
}

export interface DaySummary {
  date: IsoDate;
  scheduled: number;
  completed: number;
  missed: number;
}

/** Scheduled, completed, and missed counts for one date across every habit. */
export function summarizeDay(
  habits: readonly Habit[],
  index: Map<string, DailyRecord>,
  date: IsoDate,
  today: IsoDate,
): DaySummary {
  let scheduled = 0;
  let completed = 0;
  let missed = 0;
  for (const habit of habits) {
    const status = statusFor(habit, date, index.get(`${habit.id}|${date}`), today);
    if (status === 'UNSCHEDULED') continue;
    scheduled += 1;
    if (status === 'COMPLETED') completed += 1;
    if (status === 'MISSED') missed += 1;
  }
  return { date, scheduled, completed, missed };
}

/** Day outcomes from `from` through `today`, ready for computeStreaks. */
export function dayOutcomes(
  habits: readonly Habit[],
  index: Map<string, DailyRecord>,
  from: IsoDate,
  today: IsoDate,
): DayOutcome[] {
  return dateRange(from, today).map((date) => {
    const s = summarizeDay(habits, index, date, today);
    return { date, qualifies: s.scheduled > 0 && s.completed === s.scheduled };
  });
}

/** Earliest habit start date, or today when there are no habits. */
export function earliestStart(habits: readonly Habit[], today: IsoDate): IsoDate {
  let min = today;
  for (const h of habits) if (h.startDate < min) min = h.startDate;
  return min;
}
