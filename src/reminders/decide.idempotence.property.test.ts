import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { decideReminders, reminderKey, type PlannedReminder } from './decide';
import type {
  DailyRecord,
  Habit,
  IsoDate,
  RecordStatus,
  ReminderSettings,
  TimeOfDay,
} from '../domain/types';

/**
 * Times are drawn from a narrow band (08:00 to 08:20) so that ticks often land inside reminder
 * windows and several ticks hit the same window, which is where duplicates could appear.
 */
const BAND_START = 8 * 60;
const BAND_END = 8 * 60 + 20;

function formatMinutes(total: number): TimeOfDay {
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

const timeArb: fc.Arbitrary<TimeOfDay> = fc
  .integer({ min: BAND_START, max: BAND_END })
  .map(formatMinutes);

const DATES: IsoDate[] = ['2025-03-01', '2025-03-02', '2025-03-03'];
const dateArb = fc.constantFrom(...DATES);

const HABIT_IDS = ['habit-a', 'habit-b', 'habit-c', 'habit-d'];

const settingsArb: fc.Arbitrary<ReminderSettings> = fc.record({
  notificationsEnabled: fc.boolean(),
  morningReminderTime: timeArb,
  eveningStreakAlertTime: timeArb,
  timezone: fc.constant('Asia/Kolkata'),
});

function makeHabit(id: string, reminderTime: TimeOfDay | null): Habit {
  return {
    id,
    userId: 'user-1',
    title: `Quest ${id}`,
    icon: 'flame',
    xpReward: 10,
    startDate: '2025-01-01',
    repeat: { type: 'DAILY' },
    reminderTime,
    isArchived: false,
    archivedOn: null,
    createdAt: '2025-01-01T00:00:00.000Z',
  };
}

const habitsArb: fc.Arbitrary<Habit[]> = fc
  .subarray(HABIT_IDS, { minLength: 0 })
  .chain((ids) =>
    fc.tuple(...ids.map((id) => fc.option(timeArb, { nil: null }).map((t) => makeHabit(id, t)))),
  )
  .map((habits) => [...habits]);

const statusArb = fc.constantFrom<RecordStatus>('SCHEDULED_PENDING', 'COMPLETED', 'MISSED');

/** At most one record per (habit, date), each present or absent at random. */
function recordsArb(habits: Habit[]): fc.Arbitrary<DailyRecord[]> {
  const slots = habits.flatMap((habit) => DATES.map((date) => ({ habit, date })));
  return fc
    .tuple(...slots.map(() => fc.option(statusArb, { nil: null })))
    .map((statuses) =>
      slots.flatMap(({ habit, date }, i) => {
        const status = statuses[i];
        if (status === null) return [];
        return [
          {
            id: `${habit.id}-${date}`,
            userId: 'user-1',
            date,
            habitId: habit.id,
            status,
            completedAt: status === 'COMPLETED' ? `${date}T08:00:00.000Z` : null,
            habitTitleSnapshot: habit.title,
            xpAwarded: status === 'COMPLETED' ? habit.xpReward : 0,
          },
        ];
      }),
    );
}

interface Tick {
  localDate: IsoDate;
  localTime: TimeOfDay;
}

const tickArb: fc.Arbitrary<Tick> = fc.record({ localDate: dateArb, localTime: timeArb });

interface World {
  settings: ReminderSettings;
  habits: Habit[];
  records: DailyRecord[];
  ticks: Tick[];
}

const worldArb: fc.Arbitrary<World> = fc
  .tuple(settingsArb, habitsArb)
  .chain(([settings, habits]) =>
    fc.record({
      settings: fc.constant(settings),
      habits: fc.constant(habits),
      records: recordsArb(habits),
      ticks: fc.array(tickArb, { maxLength: 30 }),
    }),
  );

/**
 * Simulates the scheduler: each tick runs decideReminders against the current log, then the
 * dispatched reminders are appended to the log, as the Edge Function does with notification_log.
 */
function runScheduler(
  world: World,
  ticks: readonly Tick[],
  initialLog: ReadonlySet<string> = new Set(),
): { dispatched: PlannedReminder[]; log: Set<string> } {
  const log = new Set(initialLog);
  const dispatched: PlannedReminder[] = [];
  for (const tick of ticks) {
    const planned = decideReminders({
      settings: world.settings,
      localDate: tick.localDate,
      localTime: tick.localTime,
      habits: world.habits,
      records: world.records,
      sent: log,
    });
    for (const reminder of planned) {
      dispatched.push(reminder);
      log.add(reminderKey(reminder.kind, reminder.refId, reminder.localDate));
    }
  }
  return { dispatched, log };
}

const keysOf = (reminders: readonly PlannedReminder[]): string[] =>
  reminders.map((r) => reminderKey(r.kind, r.refId, r.localDate));

const sorted = (keys: Iterable<string>): string[] => [...keys].sort();

describe('Property 16: Reminder dispatch is idempotent', () => {
  // **Validates: Requirements 6.4**
  it('sends each (kind, reference, Local_Day) at most once and repeated runs add nothing', () => {
    fc.assert(
      fc.property(worldArb, (world) => {
        const first = runScheduler(world, world.ticks);
        const firstKeys = keysOf(first.dispatched);

        // Each triple is sent at most once within a run.
        expect(new Set(firstKeys).size).toBe(firstKeys.length);

        // Re-running the same sequence against the existing log sends nothing new.
        const rerun = runScheduler(world, world.ticks, first.log);
        expect(rerun.dispatched).toEqual([]);
        expect(sorted(rerun.log)).toEqual(sorted(first.log));

        // Running the sequence twice in a row from an empty log yields the same sent set.
        const twice = runScheduler(world, [...world.ticks, ...world.ticks]);
        const twiceKeys = keysOf(twice.dispatched);
        expect(new Set(twiceKeys).size).toBe(twiceKeys.length);
        expect(sorted(twiceKeys)).toEqual(sorted(firstKeys));

        // Retrying every tick (each tick delivered twice back to back) yields the same sent set.
        const retried = runScheduler(
          world,
          world.ticks.flatMap((t) => [t, t]),
        );
        expect(sorted(keysOf(retried.dispatched))).toEqual(sorted(firstKeys));
      }),
      { numRuns: 200 },
    );
  });
});
