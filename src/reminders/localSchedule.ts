import { statusFor } from '../domain/status';
import type { DailyRecord, Habit, IsoDate, ReminderSettings } from '../domain/types';
import { decideReminders, reminderKey, type PlannedReminder } from './decide';

export const SENT_KEY = 'lifequest:sent-reminders';

/**
 * Records for `date` as the reminder logic expects them: stored records plus a virtual
 * SCHEDULED_PENDING record for every scheduled quest that has no record yet.
 * Demo Mode only writes a record when a quest is checked, so pending quests have none.
 */
export function recordsForReminders(
  habits: readonly Habit[],
  records: readonly DailyRecord[],
  date: IsoDate,
): DailyRecord[] {
  const out = records.filter((r) => r.date === date);
  for (const habit of habits) {
    if (statusFor(habit, date, undefined, date) === 'UNSCHEDULED') continue;
    if (out.some((r) => r.habitId === habit.id)) continue;
    out.push({
      id: `pending-${habit.id}-${date}`,
      userId: habit.userId,
      date,
      habitId: habit.id,
      status: 'SCHEDULED_PENDING',
      completedAt: null,
      habitTitleSnapshot: habit.title,
      xpAwarded: 0,
    });
  }
  return out;
}

export interface LocalTick {
  localDate: IsoDate;
  localTime: string;
}

export function localTick(now: Date): LocalTick {
  const p = (n: number) => String(n).padStart(2, '0');
  return {
    localDate: `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`,
    localTime: `${p(now.getHours())}:${p(now.getMinutes())}`,
  };
}

/** Sent-reminder keys from this device, kept for the last 3 days only. */
export function readSent(today: IsoDate): Set<string> {
  try {
    const keys = JSON.parse(localStorage.getItem(SENT_KEY) ?? '[]') as string[];
    return new Set(keys.filter((k) => k.slice(-10) >= addDaysIso(today, -3)));
  } catch {
    return new Set();
  }
}

export function markSent(sent: Set<string>, planned: readonly PlannedReminder[]): void {
  for (const p of planned) sent.add(reminderKey(p.kind, p.refId, p.localDate));
  localStorage.setItem(SENT_KEY, JSON.stringify([...sent]));
}

function addDaysIso(date: IsoDate, days: number): IsoDate {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Reminders due on this tick that this device has not delivered yet. */
export function dueReminders(
  settings: ReminderSettings,
  habits: readonly Habit[],
  records: readonly DailyRecord[],
  now: Date,
  sent: ReadonlySet<string>,
): PlannedReminder[] {
  const { localDate, localTime } = localTick(now);
  return decideReminders({
    settings,
    localDate,
    localTime,
    habits: habits.filter((h) => statusFor(h, localDate, undefined, localDate) !== 'UNSCHEDULED'),
    records: recordsForReminders(habits, records, localDate),
    sent,
  });
}
