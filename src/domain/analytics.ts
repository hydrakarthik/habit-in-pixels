import { addDays, dateRange, daysInMonth } from './dates';
import { computeStreaks, type DayOutcome } from './streaks';
import { statusFor } from './status';
import type { DailyRecord, Habit, IsoDate } from './types';

export type Period = 'DAILY' | 'WEEK' | 'MONTH' | 'QUARTER' | 'HALF' | 'YEAR' | 'LIFETIME';

export const PERIODS: readonly { id: Period; label: string; days: number | null }[] = [
  { id: 'DAILY', label: 'Daily', days: 1 },
  { id: 'WEEK', label: '7D', days: 7 },
  { id: 'MONTH', label: 'Monthly', days: 30 },
  { id: 'QUARTER', label: '3M', days: 90 },
  { id: 'HALF', label: '6M', days: 180 },
  { id: 'YEAR', label: 'Annual', days: 365 },
  { id: 'LIFETIME', label: 'Lifetime', days: null },
];

export interface PeriodStats {
  from: IsoDate;
  to: IsoDate;
  scheduled: number;
  completed: number;
  /** completed / scheduled, or null when nothing was scheduled. */
  consistency: number | null;
  bestHabit: { title: string; ratio: number } | null;
  longestStreak: number;
  xpEarned: number;
}

/** First date of a period that ends on `today`. */
export function periodStart(period: Period, today: IsoDate, lifetimeStart: IsoDate): IsoDate {
  const def = PERIODS.find((p) => p.id === period)!;
  return def.days === null ? lifetimeStart : addDays(today, -(def.days - 1));
}

/**
 * Stats for [from, to], computed only from daily records and habit schedules.
 * Days after `today` are ignored.
 */
export function statsForRange(
  habits: readonly Habit[],
  records: readonly DailyRecord[],
  from: IsoDate,
  to: IsoDate,
  today: IsoDate,
): PeriodStats {
  const end = to > today ? today : to;
  const index = new Map<string, DailyRecord>();
  for (const r of records) index.set(`${r.habitId}|${r.date}`, r);

  let scheduled = 0;
  let completed = 0;
  let xpEarned = 0;
  const perHabit = new Map<string, { title: string; s: number; c: number }>();
  const outcomes: DayOutcome[] = [];

  for (const date of dateRange(from, end)) {
    let dayS = 0;
    let dayC = 0;
    for (const habit of habits) {
      const rec = index.get(`${habit.id}|${date}`);
      const status = statusFor(habit, date, rec, today);
      if (status === 'UNSCHEDULED') continue;
      dayS += 1;
      const entry = perHabit.get(habit.id) ?? { title: habit.title, s: 0, c: 0 };
      entry.s += 1;
      if (status === 'COMPLETED') {
        dayC += 1;
        entry.c += 1;
        xpEarned += rec?.xpAwarded ?? 0;
      }
      perHabit.set(habit.id, entry);
    }
    scheduled += dayS;
    completed += dayC;
    outcomes.push({ date, qualifies: dayS > 0 && dayS === dayC });
  }

  let bestHabit: PeriodStats['bestHabit'] = null;
  for (const e of perHabit.values()) {
    const ratio = e.c / e.s;
    if (bestHabit === null || ratio > bestHabit.ratio) bestHabit = { title: e.title, ratio };
  }

  return {
    from,
    to: end,
    scheduled,
    completed,
    consistency: scheduled === 0 ? null : completed / scheduled,
    bestHabit,
    longestStreak: computeStreaks(outcomes).longest,
    xpEarned,
  };
}

/** Highest consistency of any fully elapsed or current calendar month in the record history. */
export function bestMonthlyConsistency(
  habits: readonly Habit[],
  records: readonly DailyRecord[],
  from: IsoDate,
  today: IsoDate,
): number {
  let best = 0;
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7)) - 1;
  const endKey = today.slice(0, 7);
  for (;;) {
    const key = `${y}-${String(m + 1).padStart(2, '0')}`;
    if (key > endKey) break;
    const start = `${key}-01`;
    const end = `${key}-${String(daysInMonth(y, m)).padStart(2, '0')}`;
    const s = statsForRange(habits, records, start < from ? from : start, end, today);
    if (s.consistency !== null && s.consistency > best) best = s.consistency;
    m += 1;
    if (m === 12) {
      m = 0;
      y += 1;
    }
  }
  return best;
}
