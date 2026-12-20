import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { mergeUnlocked, TROPHIES, unlockedTrophies, type LifetimeStats } from './trophies';

const statsArb: fc.Arbitrary<LifetimeStats> = fc.record({
  longestStreak: fc.integer({ min: 0, max: 20 }),
  completedQuests: fc.integer({ min: 0, max: 200 }),
  bestMonthlyConsistency: fc.double({ min: 0, max: 1, noNaN: true }),
  hydrationDays: fc.integer({ min: 0, max: 60 }),
});

/** Independent restatement of the four trophy conditions from Requirement 14.2. */
function expected(s: LifetimeStats): string[] {
  const out: string[] = [];
  if (s.longestStreak >= 7) out.push('FLAME_7');
  if (s.completedQuests >= 100) out.push('QUESTS_100');
  if (s.bestMonthlyConsistency >= 0.9) out.push('MONTHLY_90');
  if (s.hydrationDays >= 30) out.push('HYDRATION_HERO');
  return out;
}

describe('trophies', () => {
  it('defines the four required trophies', () => {
    expect(TROPHIES.map((t) => t.name)).toEqual([
      '7-Day Flame',
      '100 Quests Cleared',
      '90% Monthly Consistency',
      'Hydration Hero',
    ]);
  });

  it('Property 14: unlocked set matches the conditions and never shrinks', () => {
    // **Validates: Requirements 14.1, 14.4**
    fc.assert(
      fc.property(statsArb, statsArb, (s, t) => {
        expect(unlockedTrophies(s)).toEqual(expected(s));
        const afterS = mergeUnlocked([], s);
        const afterT = mergeUnlocked(afterS, t);
        for (const id of afterS) expect(afterT).toContain(id);
        for (const id of expected(t)) expect(afterT).toContain(id);
      }),
      { numRuns: 300 },
    );
  });
});
