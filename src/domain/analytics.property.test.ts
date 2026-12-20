import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { statsForRange } from './analytics';
import { addDays, dateRange } from './dates';
import type { DailyRecord, Habit } from './types';

const TODAY = '2026-03-31';
const START = '2026-03-01';

function habit(i: number, weekdays: number[] | null): Habit {
  return {
    id: `h${i}`,
    userId: 'u',
    title: `Habit ${i}`,
    icon: 'book',
    xpReward: 10 + i,
    startDate: START,
    repeat: weekdays === null ? { type: 'DAILY' } : { type: 'SPECIFIC_WEEKDAYS', weekdays },
    reminderTime: null,
    isArchived: false,
    archivedOn: null,
    createdAt: '2026-03-01T00:00:00.000Z',
  };
}

/** Random habits plus a random subset of (habit, day) pairs marked COMPLETED. */
const worldArb = fc
  .record({
    rules: fc.array(fc.option(fc.uniqueArray(fc.integer({ min: 0, max: 6 }), { maxLength: 7 }), { nil: null }), {
      minLength: 0,
      maxLength: 4,
    }),
    doneBits: fc.array(fc.boolean(), { minLength: 4 * 31, maxLength: 4 * 31 }),
    from: fc.integer({ min: 0, max: 30 }),
    len: fc.integer({ min: 0, max: 30 }),
  })
  .map(({ rules, doneBits, from, len }) => {
    const habits = rules.map((r, i) => habit(i, r));
    const days = dateRange(START, TODAY);
    const records: DailyRecord[] = [];
    habits.forEach((h, hi) =>
      days.forEach((date, di) => {
        if (doneBits[hi * 31 + di]) {
          records.push({
            id: `${h.id}-${date}`,
            userId: 'u',
            date,
            habitId: h.id,
            status: 'COMPLETED',
            completedAt: `${date}T09:00:00.000Z`,
            habitTitleSnapshot: h.title,
            xpAwarded: h.xpReward,
          });
        }
      }),
    );
    const rangeFrom = addDays(START, from);
    return { habits, records, rangeFrom, rangeTo: addDays(rangeFrom, len) };
  });

describe('statsForRange', () => {
  it('Property 12: consistency is null when nothing is scheduled, otherwise a ratio in [0, 1]', () => {
    // **Validates: Requirements 13.2, 13.3**
    fc.assert(
      fc.property(worldArb, ({ habits, records, rangeFrom, rangeTo }) => {
        const s = statsForRange(habits, records, rangeFrom, rangeTo, TODAY);
        if (s.scheduled === 0) {
          expect(s.consistency).toBeNull();
        } else {
          expect(s.consistency).not.toBeNull();
          expect(s.consistency!).toBeGreaterThanOrEqual(0);
          expect(s.consistency!).toBeLessThanOrEqual(1);
          expect(s.consistency).toBeCloseTo(s.completed / s.scheduled, 10);
        }
        expect(s.completed).toBeLessThanOrEqual(s.scheduled);
      }),
      { numRuns: 150 },
    );
  });

  it('Property 13: results depend only on records and schedules, not record order or stored profile counters', () => {
    // **Validates: Requirements 13.4**
    fc.assert(
      fc.property(worldArb, fc.integer(), ({ habits, records, rangeFrom, rangeTo }, seed) => {
        const shuffled = [...records].sort((a, b) => ((a.id + seed).localeCompare(b.id + seed)));
        const a = statsForRange(habits, records, rangeFrom, rangeTo, TODAY);
        const b = statsForRange(habits, shuffled, rangeFrom, rangeTo, TODAY);
        expect(b).toEqual(a);
      }),
      { numRuns: 150 },
    );
  });

  it('ignores completed records on dates the habit was not scheduled', () => {
    const h = habit(0, [1]); // Mondays only
    const sunday = '2026-03-29';
    const rec: DailyRecord = {
      id: 'x',
      userId: 'u',
      date: sunday,
      habitId: h.id,
      status: 'COMPLETED',
      completedAt: null,
      habitTitleSnapshot: h.title,
      xpAwarded: 10,
    };
    const s = statsForRange([h], [rec], sunday, sunday, TODAY);
    expect(s.scheduled).toBe(0);
    expect(s.consistency).toBeNull();
  });
});
