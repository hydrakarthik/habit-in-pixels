import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { decideReminders, reminderKey, type ReminderKind } from './decide';
import type { DailyRecord, Habit, RecordStatus, ReminderSettings } from '../domain/types';

const MINUTES_PER_DAY = 24 * 60;
const DATES = ['2024-03-09', '2024-03-10', '2024-03-11'] as const;

function toTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** Reference window rule: the tick is due when it is 0 to 4 minutes after the target on the same day. */
function inWindow(tick: string, target: string): boolean {
  const elapsed = toMinutes(tick) - toMinutes(target);
  return elapsed >= 0 && elapsed < 5;
}

/**
 * A target time that is usually close to the tick (so windows are hit often), and sometimes
 * anywhere in the day.
 */
function targetNear(tickMinutes: number): fc.Arbitrary<string> {
  return fc.oneof(
    { weight: 3, arbitrary: fc.integer({ min: -3, max: 8 }).map((d) => tickMinutes - d) },
    { weight: 1, arbitrary: fc.integer({ min: 0, max: MINUTES_PER_DAY - 1 }) },
  )
    .filter((m) => m >= 0 && m < MINUTES_PER_DAY)
    .map(toTime);
}

const statusArb = fc.constantFrom<RecordStatus>('SCHEDULED_PENDING', 'COMPLETED', 'MISSED');

interface Scenario {
  settings: ReminderSettings;
  localDate: string;
  localTime: string;
  habits: Habit[];
  records: DailyRecord[];
  sent: Set<string>;
}

const scenarioArb: fc.Arbitrary<Scenario> = fc
  .record({
    tickMinutes: fc.integer({ min: 0, max: MINUTES_PER_DAY - 1 }),
    localDate: fc.constantFrom(...DATES),
    habitIds: fc.uniqueArray(fc.uuid(), { maxLength: 6 }),
  })
  .chain(({ tickMinutes, localDate, habitIds }) => {
    const habitArbs = habitIds.map((id) =>
      fc.record({
        id: fc.constant(id),
        reminderTime: fc.option(targetNear(tickMinutes), { nil: null }),
      }),
    );
    // Records may reference known habits or an unknown habit, on the tick date or another date.
    const refIds = [...habitIds, 'unknown-habit'];
    const recordArb = fc.record({
      habitId: fc.constantFrom(...refIds),
      date: fc.constantFrom(...DATES),
      status: statusArb,
    });
    const kinds: Array<[ReminderKind, string | null]> = [
      ['MORNING', null],
      ['EVENING', null],
      ...habitIds.map((id): [ReminderKind, string | null] => ['HABIT', id]),
    ];
    const sentKeyArb = fc.record({
      kind: fc.constantFrom(...kinds),
      date: fc.constantFrom(...DATES),
    });
    return fc.record({
      settings: fc.record({
        notificationsEnabled: fc.boolean(),
        morningReminderTime: targetNear(tickMinutes),
        eveningStreakAlertTime: targetNear(tickMinutes),
        timezone: fc.constant('Asia/Kolkata'),
      }),
      localDate: fc.constant(localDate),
      localTime: fc.constant(toTime(tickMinutes)),
      habits: fc.tuple(...habitArbs).map((hs) =>
        hs.map(
          (h): Habit => ({
            id: h.id,
            userId: 'player-1',
            title: `Habit ${h.id.slice(0, 4)}`,
            icon: 'book',
            xpReward: 10,
            startDate: '2024-01-01',
            repeat: { type: 'DAILY' },
            reminderTime: h.reminderTime,
            isArchived: false,
            archivedOn: null,
            createdAt: '2024-01-01T00:00:00.000Z',
          }),
        ),
      ),
      records: fc.array(recordArb, { maxLength: 12 }).map((rs) =>
        rs.map(
          (r, i): DailyRecord => ({
            id: `rec-${i}`,
            userId: 'player-1',
            date: r.date,
            habitId: r.habitId,
            status: r.status,
            completedAt: r.status === 'COMPLETED' ? `${r.date}T08:00:00.000Z` : null,
            habitTitleSnapshot: 'Snapshot',
            xpAwarded: r.status === 'COMPLETED' ? 10 : 0,
          }),
        ),
      ),
      sent: fc
        .array(sentKeyArb, { maxLength: 6 })
        .map((ks) => new Set(ks.map(({ kind: [k, ref], date }) => reminderKey(k, ref, date)))),
    });
  });

/** Reference model: the set of reminder keys that should be sent for a scenario. */
function expectedKeys(s: Scenario): Set<string> {
  const keys = new Set<string>();
  if (!s.settings.notificationsEnabled) return keys;
  const today = s.records.filter((r) => r.date === s.localDate);
  const add = (kind: ReminderKind, ref: string | null) => {
    const key = reminderKey(kind, ref, s.localDate);
    if (!s.sent.has(key)) keys.add(key);
  };
  if (inWindow(s.localTime, s.settings.morningReminderTime)) add('MORNING', null);
  if (
    inWindow(s.localTime, s.settings.eveningStreakAlertTime) &&
    today.some((r) => r.status !== 'COMPLETED')
  ) {
    add('EVENING', null);
  }
  for (const h of s.habits) {
    if (
      h.reminderTime !== null &&
      inWindow(s.localTime, h.reminderTime) &&
      today.some((r) => r.habitId === h.id && r.status === 'SCHEDULED_PENDING')
    ) {
      add('HABIT', h.id);
    }
  }
  return keys;
}

describe('Property 15: Reminders fire only when due, enabled, and pending', () => {
  // **Validates: Requirements 6.1, 6.2, 6.3, 6.6**
  it('sends exactly the reminders that are enabled, in window, condition-met, and not yet logged', () => {
    fc.assert(
      fc.property(scenarioArb, (s) => {
        const planned = decideReminders(s);
        const plannedKeys = planned.map((p) => reminderKey(p.kind, p.refId, p.localDate));

        // No duplicates within a single tick.
        expect(new Set(plannedKeys).size).toBe(plannedKeys.length);

        // Every planned reminder satisfies all conditions, and every due reminder is planned.
        expect(new Set(plannedKeys)).toEqual(expectedKeys(s));

        for (const p of planned) {
          expect(p.localDate).toBe(s.localDate);
          expect(p.refId === null).toBe(p.kind !== 'HABIT');
        }
      }),
      { numRuns: 300 },
    );
  });

  // **Validates: Requirements 6.6**
  it('sends nothing when notifications are disabled', () => {
    fc.assert(
      fc.property(scenarioArb, (s) => {
        const disabled = { ...s, settings: { ...s.settings, notificationsEnabled: false } };
        expect(decideReminders(disabled)).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});
