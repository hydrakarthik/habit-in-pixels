import { beforeEach, describe, expect, it } from 'vitest';
import { LocalCommunity, COMMUNITY_KEY, demoFriendFor } from './community';
import { LocalRepository, STORAGE_KEYS } from './LocalRepository';

/** Minimal in-memory LocalStorage, since tests run in the node environment. */
function installLocalStorage(): Map<string, string> {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: Storage }).localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => void store.set(k, String(v)),
    removeItem: (k) => void store.delete(k),
    clear: () => store.clear(),
    key: (i) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  };
  return store;
}

describe('LocalRepository new player', () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = installLocalStorage();
  });

  it('starts with no quests, no records, and a fresh profile', async () => {
    const repo = new LocalRepository();
    await repo.startDemo();
    expect(await repo.listHabits({ includeArchived: true })).toEqual([]);
    expect(await repo.listRecords('0000-01-01', '9999-12-31')).toEqual([]);
    const profile = await repo.getProfile();
    expect(profile).toMatchObject({
      playerName: 'Player',
      totalXp: 0,
      level: 1,
      currentStreak: 0,
      longestStreak: 0,
      unlockedAchievements: [],
    });
  });

  it('deletes sample data left by older versions, including notification history', () => {
    store.set(STORAGE_KEYS.session, JSON.stringify({ userId: 'demo-player', email: null, mode: 'demo' }));
    store.set(STORAGE_KEYS.habits, JSON.stringify([{ id: 'seed-habit-1' }, { id: 'mine' }]));
    store.set(STORAGE_KEYS.records, JSON.stringify([{ id: 'seed-rec-1' }]));
    store.set(STORAGE_KEYS.profile, JSON.stringify({ currentStreak: 8 }));
    store.set('lifequest:inbox', '[{"id":"x"}]');
    store.set('lifequest:sent-reminders', '["k"]');
    store.set('lifequest:theme', 'dark');

    new LocalRepository();

    expect([...store.keys()]).toEqual(['lifequest:theme']);
  });

  it('keeps data a player created without sample quests', () => {
    store.set(STORAGE_KEYS.habits, JSON.stringify([{ id: 'mine' }]));
    new LocalRepository();
    expect(store.get(STORAGE_KEYS.habits)).toBe(JSON.stringify([{ id: 'mine' }]));
  });
});

describe('LocalCommunity new player', () => {
  beforeEach(() => {
    installLocalStorage();
  });

  it('has no friends at first', () => {
    expect(new LocalCommunity().getState().friends).toEqual([]);
  });

  it('drops sample friends saved by older versions and keeps added ones', () => {
    const added = demoFriendFor('HIP-ABCD');
    localStorage.setItem(
      COMMUNITY_KEY,
      JSON.stringify({ sharing: false, myCode: 'HIP-ZZZZ', friends: [demoFriendFor('HIP-ARJN', true), added] }),
    );
    expect(new LocalCommunity().getState().friends).toEqual([added]);
  });
});
