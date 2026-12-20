import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { isScheduled } from './schedule';
import type { Habit, IsoDate, RepeatRule } from './types';

const MS_PER_DAY = 86_400_000;

/** Converts a day offset from a start date into a YYYY-MM-DD string, using UTC so no local zone applies. */
function addDays(start: IsoDate, offset: number): IsoDate {
  return new Date(Date.parse(`${start}T00:00:00Z`) + offset * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Builds a SPECIFIC_WEEKDAYS habit with no archive date. */
function weekdayHabit(startDate: IsoDate, weekdays: number[]): Habit {
  const repeat: RepeatRule = { type: 'SPECIFIC_WEEKDAYS', weekdays };
  return {
    id: 'habit-1',
    userId: 'user-1',
    title: 'Test habit',
    icon: 'flame',
    xpReward: 10,
    startDate,
    repeat,
    reminderTime: null,
    isArchived: false,
    archivedOn: null,
    createdAt: '2024-01-01T00:00:00Z',
  };
}

const startDateArb = fc
  .date({ min: new Date('1970-01-01T00:00:00Z'), max: new Date('2099-12-31T00:00:00Z'), noInvalidDate: true })
  .map((d) => d.toISOString().slice(0, 10));

// Any subset of weekday numbers 0 (Sunday) to 6 (Saturday), including the empty set.
const weekdaySetArb = fc.uniqueArray(fc.integer({ min: 0, max: 6 }), { maxLength: 7 });

// Offset in days from start_date, so the generated date is always on or after start_date.
const offsetArb = fc.integer({ min: 0, max: 3650 });

describe('Property 1: Weekday schedule matches the rule', () => {
  it('schedules a SPECIFIC_WEEKDAYS habit on D if and only if the weekday of D is in repeat_days', () => {
    fc.assert(
      fc.property(startDateArb, weekdaySetArb, offsetArb, (startDate, weekdays, offset) => {
        const habit = weekdayHabit(startDate, weekdays);
        const date = addDays(startDate, offset);

        // Independent oracle: the JavaScript Date API reports Sunday as 0, matching repeat_days.
        const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
        const expected = weekdays.includes(weekday);

        return isScheduled(habit, date) === expected;
      }),
      { numRuns: 100 },
    );
  });
});
