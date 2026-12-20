import type { DailyRecord } from './types';

/**
 * Total XP for a list of daily records: the sum of `xpAwarded` over records
 * whose status is COMPLETED. Records in any other status contribute 0.
 * The result does not depend on record order.
 */
export function totalXp(records: DailyRecord[]): number {
  let total = 0;
  for (const record of records) {
    if (record.status === 'COMPLETED') {
      total += record.xpAwarded;
    }
  }
  return total;
}
