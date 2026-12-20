import { describe, expect, it } from 'vitest';
import { demoFriendFor, isValidCode, normalizeCode, rankLeaderboard, type SharedProgress } from './community';

const me: SharedProgress = { name: 'KARTHIK', avatarId: 'adventurer', level: 12, streak: 8, weeklyXp: 900 };

describe('community', () => {
  it('normalizes and validates friend codes', () => {
    expect(normalizeCode(' hip-7k2p ')).toBe('HIP-7K2P');
    expect(normalizeCode('7k2p')).toBe('HIP-7K2P');
    expect(isValidCode('HIP-7K2P')).toBe(true);
    expect(isValidCode('HIP-7K2')).toBe(false);
  });

  it('builds the same demo friend for the same code', () => {
    expect(demoFriendFor('HIP-ABCD')).toEqual(demoFriendFor('HIP-ABCD'));
  });

  it('ranks by the chosen stat, gives ties the same rank, and marks the private player row', () => {
    const friends = [
      { ...demoFriendFor('HIP-AAAA'), name: 'A', weeklyXp: 1000, streak: 1, level: 1 },
      { ...demoFriendFor('HIP-BBBB'), name: 'B', weeklyXp: 900, streak: 8, level: 12 },
      { ...demoFriendFor('HIP-CCCC'), name: 'C', weeklyXp: 100, streak: 30, level: 2 },
    ];
    const rows = rankLeaderboard(me, false, friends, 'weeklyXp');
    expect(rows.map((r) => [r.name, r.rank])).toEqual([
      ['A', 1],
      ['B', 2],
      ['KARTHIK', 2],
      ['C', 4],
    ]);
    expect(rows.find((r) => r.isMe)?.visibleToFriends).toBe(false);
    expect(rankLeaderboard(me, true, friends, 'streak')[0].name).toBe('C');
  });
});
