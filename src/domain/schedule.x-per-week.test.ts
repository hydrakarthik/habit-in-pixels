import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { isScheduled } from './schedule';
import type { Habit, IsoDate } from './types';

/**
 * Property 2: X-per-week schedule yields exactly X days.
 *
 * **Validates: Requirements 7.5**
 */

const DAY_MS = 86_400_000;
const EPOCH_MS = Date.UTC(2000, 0, 1);

/** Converts a day offset from 2000-01-01 (UTC) into a YYYY-MM-DD string. */
function isoFromOffset(offset: number): IsoDate {
  return new Date(EPOCH_MS + offset * DAY_MS).toISOString().slice(0, 10);
}

/** Offset of the first Monday on or after the given offset. */
function firstMondayOnOrAfter(offset: number): number {
  const sundayBasedWeekday = new Date(EPOCH_MS + offset * DAY_MS).getUTCDay();
  const daysUntilMonday = (1 - sundayBasedWeekday + 7) % 7;
  return offset + daysUntilMonday;
}

function xPerWeekHabit(startDate: IsoDate, timesPerWeek: number): Habit {
  return {
    id: 'habit-x',
    userId: 'user-x',
    title: 'Property habit',
    icon: 'dumbbell',
    xpReward: 10,
    startDate,
    repeat: { type: 'X_DAYS_PER_WEEK', timesPerWeek },
    reminderTime: null,
    isArchived: false,
    archivedOn: null,
    createdAt: '2000-01-01T00:00:00Z',
  };
}

describe('X_DAYS_PER_WEEK schedule count (Property 2)', () => {
  it('schedules exactly X days in every Monday-to-Sunday week on or after start_date', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 7 }),
        fc.integer({ min: 0, max: 20_000 }),
        fc.integer({ min: 0, max: 400 }),
        (x, startOffset, weekIndex) => {
          const startDate = isoFromOffset(startOffset);
          // Monday of the week; every day in that week is on or after start_date.
          const monday = firstMondayOnOrAfter(startOffset) + weekIndex * 7;
          const habit = xPerWeekHabit(startDate, x);

          let scheduledDays = 0;
          for (let day = monday; day < monday + 7; day++) {
            if (isScheduled(habit, isoFromOffset(day))) scheduledDays++;
          }

          return scheduledDays === x;
        },
      ),
      { numRuns: 100 },
    );
  });
});
