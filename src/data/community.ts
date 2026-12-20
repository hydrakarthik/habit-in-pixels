/**
 * Friends leaderboard. Sharing is opt-in: a player appears to friends only when `sharing` is on,
 * and only these fields are shared: name, avatar, level, current streak, and XP earned this week.
 * Habit names and daily records are never shared.
 *
 * Demo Mode uses LocalCommunity, which stores sample friends in LocalStorage. A Supabase adapter
 * can implement CommunityRepository later (friend codes table plus a shared_progress view).
 */

export interface SharedProgress {
  name: string;
  avatarId: string;
  level: number;
  streak: number;
  weeklyXp: number;
}

export interface Friend extends SharedProgress {
  id: string;
  code: string;
  /** Sample friend shipped with Demo Mode. */
  demo: boolean;
}

export interface CommunityState {
  sharing: boolean;
  myCode: string;
  friends: Friend[];
}

export interface CommunityRepository {
  getState(): CommunityState;
  setSharing(on: boolean): CommunityState;
  addFriend(code: string): Friend;
  removeFriend(id: string): CommunityState;
  subscribe(listener: () => void): () => void;
}

export const COMMUNITY_KEY = 'lifequest:community';
const CODE_PATTERN = /^HIP-[A-Z0-9]{4}$/;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const AVATARS = ['adventurer', 'ranger', 'slime', 'mage', 'robot', 'fox'];
const NAMES = ['ARJUN', 'PRIYA', 'MEERA', 'DEV', 'SANA', 'ROHAN', 'ISHA', 'VIKRAM', 'NAINA', 'KABIR', 'TARA', 'ZAID'];

/** Normalizes user input like " hip-7k2p " to "HIP-7K2P". */
export function normalizeCode(raw: string): string {
  const s = raw.trim().toUpperCase().replace(/\s+/g, '');
  return s.startsWith('HIP-') ? s : `HIP-${s.replace(/^HIP/, '')}`;
}

export function isValidCode(code: string): boolean {
  return CODE_PATTERN.test(code);
}

/** Small string hash for deterministic demo data. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function codeFromSeed(seed: number): string {
  let out = '';
  let n = seed;
  for (let i = 0; i < 4; i += 1) {
    out += CODE_CHARS[n % CODE_CHARS.length];
    n = Math.floor(n / CODE_CHARS.length) + 7 * (i + 1);
  }
  return `HIP-${out}`;
}

/** Builds a believable demo friend for a code. The same code always gives the same friend. */
export function demoFriendFor(code: string, demo = false): Friend {
  const h = hash(code);
  return {
    id: `friend-${code}`,
    code,
    demo,
    name: NAMES[h % NAMES.length],
    avatarId: AVATARS[(h >>> 4) % AVATARS.length],
    level: 3 + ((h >>> 8) % 18),
    streak: (h >>> 12) % 25,
    weeklyXp: 120 + ((h >>> 16) % 1100),
  };
}

/** A new player has no friends until they add some. */
function initialState(): CommunityState {
  return {
    sharing: false,
    myCode: codeFromSeed(hash(`${Date.now()}-${Math.random()}`)),
    friends: [],
  };
}

export class LocalCommunity implements CommunityRepository {
  private readonly listeners = new Set<() => void>();

  getState(): CommunityState {
    const raw = localStorage.getItem(COMMUNITY_KEY);
    if (raw) {
      try {
        const state = JSON.parse(raw) as CommunityState;
        // Older versions added sample friends. They are dropped; friends the player added stay.
        return { ...state, friends: state.friends.filter((f) => !f.demo) };
      } catch {
        /* fall through and reset */
      }
    }
    const fresh = initialState();
    this.write(fresh, false);
    return fresh;
  }

  setSharing(on: boolean): CommunityState {
    const next = { ...this.getState(), sharing: on };
    this.write(next);
    return next;
  }

  addFriend(rawCode: string): Friend {
    const code = normalizeCode(rawCode);
    if (!isValidCode(code)) throw new Error('Friend codes look like HIP-7K2P.');
    const state = this.getState();
    if (code === state.myCode) throw new Error("That's your own code.");
    if (state.friends.some((f) => f.code === code)) throw new Error('That friend is already on your list.');
    const friend = demoFriendFor(code);
    this.write({ ...state, friends: [...state.friends, friend] });
    return friend;
  }

  removeFriend(id: string): CommunityState {
    const state = this.getState();
    const next = { ...state, friends: state.friends.filter((f) => f.id !== id) };
    this.write(next);
    return next;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private write(state: CommunityState, notify = true): void {
    localStorage.setItem(COMMUNITY_KEY, JSON.stringify(state));
    if (notify) for (const l of this.listeners) l();
  }
}

export type LeaderboardSort = 'weeklyXp' | 'streak' | 'level';

export interface LeaderboardRow extends SharedProgress {
  id: string;
  isMe: boolean;
  /** False when this is the player and sharing is off: only they can see the row. */
  visibleToFriends: boolean;
  rank: number;
}

/** Ranks the player and friends by the chosen stat. Ties share a rank (1, 2, 2, 4). */
export function rankLeaderboard(
  me: SharedProgress,
  sharing: boolean,
  friends: readonly Friend[],
  sort: LeaderboardSort,
): LeaderboardRow[] {
  const rows = [
    { ...me, id: 'me', isMe: true, visibleToFriends: sharing },
    ...friends.map((f) => ({ ...f, isMe: false, visibleToFriends: true })),
  ];
  const tieBreak: LeaderboardSort[] = ['weeklyXp', 'streak', 'level'];
  rows.sort((a, b) => {
    for (const key of [sort, ...tieBreak]) {
      if (b[key] !== a[key]) return b[key] - a[key];
    }
    return a.name.localeCompare(b.name);
  });
  const ranked: LeaderboardRow[] = [];
  rows.forEach((row, i) => {
    const prev = ranked[i - 1];
    const rank = prev && rows[i - 1][sort] === row[sort] ? prev.rank : i + 1;
    ranked.push({ ...row, rank });
  });
  return ranked;
}
