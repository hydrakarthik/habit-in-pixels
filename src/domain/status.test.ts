import { describe, expect, it } from 'vitest';
import type { DailyRecord, Habit } from './types';
import { statusFor } from './status';

const TODAY = '2024-06-15';

function habit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'h1',
    userId: 'u1',
    title: 'Gym',
    icon: 'dumbbell',
    xpReward: 50,
    startDate: '2024-01-01',
    repeat: { type: 'DAILY' },
    reminderTime: null,
    isArchived: false,
    archivedOn: null,
    createdAt: '2024-01-01T00:00:00Z',
    ...overrides,
  };
}

function record(status: DailyRecord['status'], date: string): DailyRecord {
  return {
    id: 'r1',
    userId: 'u1',
    date,
    habitId: 'h1',
    status,
    completedAt: status === 'COMPLETED' ? `${date}T09:00:00Z` : null,
    habitTitleSnapshot: 'Gym',
    xpAwarded: status === 'COMPLETED' ? 50 : 0,
  };
}

describe('statusFor', () => {
  it('returns UNSCHEDULED when the repeat rule does not apply, even with a record', () => {
    const weekdaysOnly = habit({ repeat: { type: 'SPECIFIC_WEEKDAYS', weekdays: [1] } });
    // 2024-06-15 is a Saturday, so weekday 1 (Monday) does not apply.
    expect(statusFor(weekdaysOnly, TODAY, undefined, TODAY)).toBe('UNSCHEDULED');
    expect(statusFor(weekdaysOnly, TODAY, record('COMPLETED', TODAY), TODAY)).toBe('UNSCHEDULED');
  });

  it('returns UNSCHEDULED before start_date and after archived_on', () => {
    const archived = habit({ archivedOn: '2024-06-01', isArchived: true });
    expect(statusFor(habit({ startDate: '2024-06-20' }), TODAY, undefined, TODAY)).toBe('UNSCHEDULED');
    expect(statusFor(archived, TODAY, undefined, TODAY)).toBe('UNSCHEDULED');
  });

  it('returns the stored status when a record exists on a scheduled date', () => {
    const past = '2024-06-10';
    expect(statusFor(habit(), past, record('COMPLETED', past), TODAY)).toBe('COMPLETED');
    expect(statusFor(habit(), past, record('MISSED', past), TODAY)).toBe('MISSED');
    expect(statusFor(habit(), TODAY, record('COMPLETED', TODAY), TODAY)).toBe('COMPLETED');
    expect(statusFor(habit(), TODAY, record('SCHEDULED_PENDING', TODAY), TODAY)).toBe(
      'SCHEDULED_PENDING',
    );
  });

  it('returns SCHEDULED_PENDING for a scheduled date equal to today with no record', () => {
    expect(statusFor(habit(), TODAY, undefined, TODAY)).toBe('SCHEDULED_PENDING');
  });

  it('returns MISSED for a scheduled date before today with no record', () => {
    expect(statusFor(habit(), '2024-06-14', undefined, TODAY)).toBe('MISSED');
    expect(statusFor(habit(), '2024-01-01', undefined, TODAY)).toBe('MISSED');
  });

  it('returns SCHEDULED_PENDING for a scheduled future date with no record', () => {
    expect(statusFor(habit(), '2024-06-16', undefined, TODAY)).toBe('SCHEDULED_PENDING');
  });

  it('compares dates across a month boundary', () => {
    expect(statusFor(habit(), '2024-05-31', undefined, '2024-06-01')).toBe('MISSED');
    expect(statusFor(habit(), '2024-06-01', undefined, '2024-06-01')).toBe('SCHEDULED_PENDING');
  });
});
