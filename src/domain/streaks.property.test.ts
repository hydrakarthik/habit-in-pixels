import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { computeStreaks, type DayOutcome } from './streaks';

/** Turns a boolean list into an ascending day sequence ending at "today". */
function toDays(flags: boolean[]): DayOutcome[] {
  const today = '2026-06-30';
  return flags.map((qualifies, i) => ({ date: addDays(today, i - flags.length + 1), qualifies }));
}

/** Naive reference: scan every run for longest, then walk back from today (or yesterday). */
function reference(flags: boolean[]): { current: number; longest: number } {
  let longest = 0;
  for (let i = 0; i < flags.length; i += 1) {
    let j = i;
    while (j < flags.length && flags[j]) j += 1;
    longest = Math.max(longest, j - i);
  }
  let end = flags.length - 1;
  if (end >= 0 && !flags[end]) end -= 1;
  let current = 0;
  while (end - current >= 0 && flags[end - current]) current += 1;
  return { current, longest };
}

const flagsArb = fc.array(fc.boolean(), { maxLength: 120 });

describe('computeStreaks', () => {
  it('Property 10: matches a naive reference model', () => {
    // **Validates: Requirements 11.4, 11.5**
    fc.assert(
      fc.property(flagsArb, (flags) => {
        expect(computeStreaks(toDays(flags))).toEqual(reference(flags));
      }),
      { numRuns: 300 },
    );
  });

  it('Property 11: longest streak is at least the current streak', () => {
    // **Validates: Requirements 11.6**
    fc.assert(
      fc.property(flagsArb, (flags) => {
        const { current, longest } = computeStreaks(toDays(flags));
        expect(longest).toBeGreaterThanOrEqual(current);
      }),
      { numRuns: 300 },
    );
  });

  it('keeps the streak through yesterday while today is still open', () => {
    expect(computeStreaks(toDays([true, true, true, false])).current).toBe(3);
    expect(computeStreaks(toDays([true, true, false, false])).current).toBe(0);
    expect(computeStreaks(toDays([true, true, true, true])).current).toBe(4);
    expect(computeStreaks([])).toEqual({ current: 0, longest: 0 });
  });
});
