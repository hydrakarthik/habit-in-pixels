import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { validateHabitInput, TITLE_MAX_LENGTH, XP_REWARD_MAX, XP_REWARD_MIN } from './validation';
import type { HabitInput } from './types';

const baseInput = (title: string, xpReward: number): HabitInput => ({
  title,
  icon: 'sword',
  xpReward,
  startDate: '2024-01-01',
  repeat: { type: 'DAILY' },
  reminderTime: null,
});

// Title length as the spec counts it: trimmed, measured in Unicode code points.
const titleLengthOf = (title: string): number => Array.from(title.trim()).length;

const titleArb = fc.oneof(
  fc.string({ maxLength: 90 }),
  fc.string({ unit: 'grapheme', maxLength: 90 }),
  fc.stringMatching(/^[ \t\n]{0,70}[a-z]{0,70}$/),
  fc
    .record({
      emojis: fc.integer({ min: 0, max: 70 }),
      letters: fc.integer({ min: 0, max: 70 }),
    })
    .map(({ emojis, letters }) => '\u{1F600}'.repeat(emojis) + 'a'.repeat(letters)),
);

describe('validateHabitInput', () => {
  it('accepts a 1-character title and the minimum XP reward', () => {
    expect(validateHabitInput(baseInput('a', XP_REWARD_MIN))).toEqual({ ok: true });
  });

  it('accepts a 60-character title and the maximum XP reward', () => {
    expect(validateHabitInput(baseInput('x'.repeat(TITLE_MAX_LENGTH), XP_REWARD_MAX))).toEqual({
      ok: true,
    });
  });

  it('rejects an empty or whitespace-only title', () => {
    const result = validateHabitInput(baseInput('   ', 10));
    expect(result.ok).toBe(false);
  });

  it('rejects a 61-character title', () => {
    const result = validateHabitInput(baseInput('x'.repeat(TITLE_MAX_LENGTH + 1), 10));
    expect(result.ok).toBe(false);
  });

  it('rejects XP rewards of 0 and 501', () => {
    expect(validateHabitInput(baseInput('ok', 0)).ok).toBe(false);
    expect(validateHabitInput(baseInput('ok', XP_REWARD_MAX + 1)).ok).toBe(false);
  });

  it('Property 4: accepts exactly when title is 1-60 characters and xp_reward is 1-500', () => {
    // **Validates: Requirements 7.2, 7.3**
    fc.assert(
      fc.property(titleArb, fc.integer({ min: -1000, max: 1000 }), (title, xp) => {
        const len = titleLengthOf(title);
        const expected = len >= 1 && len <= TITLE_MAX_LENGTH && xp >= XP_REWARD_MIN && xp <= XP_REWARD_MAX;
        expect(validateHabitInput(baseInput(title, xp)).ok).toBe(expected);
      }),
      { numRuns: 200 },
    );
  });
});
