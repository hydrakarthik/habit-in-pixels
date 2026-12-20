import { describe, expect, it } from 'vitest';
import type { DailyRecord, Habit, ReminderSettings } from '../domain/types';
import { dueReminders } from './localSchedule';

const habit = (id: string, reminderTime: string | null): Habit => ({
  id,
  userId: 'u',
  title: id,
  icon: 'dumbbell',
  xpReward: 50,
  startDate: '2026-01-01',
  repeat: { type: 'DAILY' },
  reminderTime,
  isArchived: false,
  archivedOn: null,
  createdAt: '2026-01-01T00:00:00.000Z',
});

const settings: ReminderSettings = {
  notificationsEnabled: true,
  morningReminderTime: '08:00',
  eveningStreakAlertTime: '20:30',
  timezone: 'UTC',
};

const at = (hhmm: string) => new Date(`2026-06-10T${hhmm}:00`);

describe('dueReminders (Demo Mode)', () => {
  it('fires a habit reminder for a pending quest that has no stored record', () => {
    const due = dueReminders(settings, [habit('gym', '07:00')], [], at('07:02'), new Set());
    expect(due).toEqual([{ kind: 'HABIT', refId: 'gym', localDate: '2026-06-10' }]);
  });

  it('fires the evening alert only while a quest is still pending', () => {
    const habits = [habit('gym', null)];
    expect(dueReminders(settings, habits, [], at('20:31'), new Set()).map((r) => r.kind)).toEqual(['EVENING']);
    const done: DailyRecord = {
      id: 'r',
      userId: 'u',
      date: '2026-06-10',
      habitId: 'gym',
      status: 'COMPLETED',
      completedAt: null,
      habitTitleSnapshot: 'gym',
      xpAwarded: 50,
    };
    expect(dueReminders(settings, habits, [done], at('20:31'), new Set())).toEqual([]);
  });

  it('sends nothing when reminders are off', () => {
    expect(dueReminders({ ...settings, notificationsEnabled: false }, [habit('gym', '07:00')], [], at('07:00'), new Set())).toEqual([]);
  });
});
