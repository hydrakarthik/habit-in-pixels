import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { totalXp } from './xp';
import type { DailyRecord, RecordStatus } from './types';

const isoDateArb = fc
  .date({ min: new Date('2020-01-01T00:00:00Z'), max: new Date('2030-12-31T00:00:00Z'), noInvalidDate: true })
  .map((d) => d.toISOString().slice(0, 10));

const statusArb = fc.constantFrom<RecordStatus>('SCHEDULED_PENDING', 'COMPLETED', 'MISSED');

const recordArb: fc.Arbitrary<DailyRecord> = fc.record({
  id: fc.uuid(),
  userId: fc.uuid(),
  date: isoDateArb,
  habitId: fc.uuid(),
  status: statusArb,
  completedAt: fc.option(fc.constant('2024-01-01T08:00:00.000Z'), { nil: null }),
  habitTitleSnapshot: fc.string({ minLength: 1, maxLength: 60 }),
  xpAwarded: fc.nat({ max: 500 }),
});

/** A list of records paired with a random permutation of the same list. */
const recordsWithPermutationArb = fc
  .array(recordArb, { maxLength: 50 })
  .chain((records) =>
    fc.tuple(
      fc.constant(records),
      fc.shuffledSubarray(records, { minLength: records.length, maxLength: records.length }),
    ),
  );

/** Reference model: filter COMPLETED records, then sum their awards. */
function referenceTotal(records: DailyRecord[]): number {
  return records
    .filter((r) => r.status === 'COMPLETED')
    .map((r) => r.xpAwarded)
    .reduce((a, b) => a + b, 0);
}

describe('Property 8: Total XP is the order-independent sum of completed awards', () => {
  // **Validates: Requirements 11.1**
  it('equals the sum of xpAwarded over COMPLETED records for any permutation', () => {
    fc.assert(
      fc.property(recordsWithPermutationArb, ([records, permuted]) => {
        const expected = referenceTotal(records);
        expect(totalXp(records)).toBe(expected);
        expect(totalXp(permuted)).toBe(expected);
      }),
      { numRuns: 200 },
    );
  });
});
