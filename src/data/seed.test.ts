import { describe, expect, it } from 'vitest';
import { levelFromTotalXp } from '../domain/progression';
import { computeStreaks, dayOutcomes, indexRecords } from '../domain/streaks';
import { totalXp } from '../domain/xp';
import { buildSeed } from './seed';

describe('buildSeed', () => {
  const today = '2026-12-20';
  const seed = buildSeed('demo', today, 'UTC');

  it('creates five daily habits and 90 days of records', () => {
    expect(seed.habits.map((h) => [h.title, h.xpReward])).toEqual([
      ['Gym', 50],
      ['Drink 3L Water', 20],
      ['Study AI/ML', 40],
      ['Read 10 Pages', 20],
      ['Meditation', 30],
    ]);
    expect(seed.records).toHaveLength(90 * 5);
  });

  it('lands on Level 12 with 1,250 of 1,500 XP', () => {
    const xp = totalXp(seed.records);
    expect(xp).toBe(seed.profile.totalXp);
    expect(levelFromTotalXp(xp)).toEqual({ level: 12, intoLevel: 1250, requiredForLevel: 1500 });
  });

  it('has an 8-day current streak', () => {
    const outcomes = dayOutcomes(seed.habits, indexRecords(seed.records), seed.habits[0].startDate, today);
    expect(computeStreaks(outcomes).current).toBe(8);
  });
});
