import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { levelFromTotalXp, xpForLevel, cumulativeXpForLevel } from './progression';

/**
 * Reference model taken directly from the spec: cumulative(L) is the sum of
 * xpForLevel(l) for l from 1 to L - 1, computed term by term.
 */
function referenceCumulative(level: number): number {
  let sum = 0;
  for (let l = 1; l <= level - 1; l += 1) {
    sum += 100 * l + 300;
  }
  return sum;
}

describe('Property 9: Level lies within its XP band', () => {
  // **Validates: Requirements 11.2, 11.3**
  it('places any non-negative total XP inside its level band with intoLevel in range', () => {
    fc.assert(
      fc.property(fc.nat({ max: 1_000_000_000 }), (totalXp) => {
        const { level, intoLevel } = levelFromTotalXp(totalXp);

        expect(level).toBeGreaterThanOrEqual(1);
        expect(referenceCumulative(level)).toBeLessThanOrEqual(totalXp);
        expect(totalXp).toBeLessThan(referenceCumulative(level + 1));

        expect(intoLevel).toBeGreaterThanOrEqual(0);
        expect(intoLevel).toBeLessThan(xpForLevel(level));
        expect(intoLevel).toBe(totalXp - referenceCumulative(level));
      }),
      { numRuns: 200 },
    );
  });

  // **Validates: Requirements 11.2, 11.3**
  it('agrees with the reference cumulative model for small totals across every band', () => {
    fc.assert(
      fc.property(fc.nat({ max: 50_000 }), (totalXp) => {
        const { level } = levelFromTotalXp(totalXp);
        expect(cumulativeXpForLevel(level)).toBe(referenceCumulative(level));
        expect(cumulativeXpForLevel(level)).toBeLessThanOrEqual(totalXp);
        expect(totalXp).toBeLessThan(cumulativeXpForLevel(level + 1));
      }),
      { numRuns: 200 },
    );
  });
});
