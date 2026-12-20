import type { HabitInput } from './types';

export const TITLE_MAX_LENGTH = 60;
export const XP_REWARD_MIN = 1;
export const XP_REWARD_MAX = 500;

export type ValidationError = { field: string; message: string };

export type HabitValidationResult = { ok: true } | { ok: false; errors: ValidationError[] };

/**
 * Validates the title and XP reward of a habit input.
 * The title must be 1 to 60 characters after trimming whitespace.
 * The XP reward must be an integer from 1 to 500.
 * Other fields are not validated here.
 */
export function validateHabitInput(input: HabitInput): HabitValidationResult {
  const errors: ValidationError[] = [];

  // Count Unicode code points so an emoji counts as one character, not two UTF-16 units.
  const titleLength = Array.from(input.title.trim()).length;
  if (titleLength === 0) {
    errors.push({ field: 'title', message: 'Title is required.' });
  } else if (titleLength > TITLE_MAX_LENGTH) {
    errors.push({
      field: 'title',
      message: `Title must be ${TITLE_MAX_LENGTH} characters or fewer.`,
    });
  }

  const xp = input.xpReward;
  if (!Number.isInteger(xp) || xp < XP_REWARD_MIN || xp > XP_REWARD_MAX) {
    errors.push({
      field: 'xpReward',
      message: `XP reward must be a whole number from ${XP_REWARD_MIN} to ${XP_REWARD_MAX}.`,
    });
  }

  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}
