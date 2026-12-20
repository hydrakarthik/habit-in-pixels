import type { LevelInfo } from './types';

/** XP needed to finish level `level`: 100 * level + 300. */
export function xpForLevel(level: number): number {
  return 100 * level + 300;
}

/**
 * Total XP needed to reach `level`, which is the sum of xpForLevel(l) for l from 1 to level - 1.
 * cumulativeXpForLevel(1) is 0.
 */
export function cumulativeXpForLevel(level: number): number {
  if (level <= 1) return 0;
  // Closed form of sum_{l=1}^{L-1} (100 * l + 300) = (L - 1) * (50 * L + 300).
  return (level - 1) * (50 * level + 300);
}

/**
 * Returns the level for a total XP amount. The level is the highest L >= 1 whose cumulative
 * requirement is less than or equal to totalXp.
 */
export function levelFromTotalXp(totalXp: number): LevelInfo {
  if (!Number.isFinite(totalXp) || totalXp < 0) {
    throw new RangeError(`totalXp must be a non-negative finite number, got ${totalXp}`);
  }

  // Start from a closed-form estimate of the largest L with (L - 1)(50L + 300) <= totalXp,
  // then correct it so the result is exact even when floating-point rounding is off.
  // (L - 1)(50L + 300) = 50L^2 + 250L - 300, so the positive root of 50L^2 + 250L - (300 + totalXp) = 0 bounds L.
  let level = Math.max(1, Math.floor((-250 + Math.sqrt(62500 + 200 * (300 + totalXp))) / 100));
  while (level > 1 && cumulativeXpForLevel(level) > totalXp) level -= 1;
  while (cumulativeXpForLevel(level + 1) <= totalXp) level += 1;

  return {
    level,
    intoLevel: totalXp - cumulativeXpForLevel(level),
    requiredForLevel: xpForLevel(level),
  };
}
