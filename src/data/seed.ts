import { addDays, dateRange } from '../domain/dates';
import { cumulativeXpForLevel } from '../domain/progression';
import type { DailyRecord, Habit, IsoDate, UserProfile } from '../domain/types';

export const SEED_PLAYER_NAME = 'KARTHIK';
export const SEED_HISTORY_DAYS = 90;
export const SEED_STREAK_DAYS = 8;
/** Level 12 with 1,250 of 1,500 XP. */
export const SEED_TOTAL_XP = cumulativeXpForLevel(12) + 1250;

const SEED_HABITS: readonly { title: string; icon: string; xp: number; reminder: string | null }[] = [
  { title: 'Gym', icon: 'dumbbell', xp: 50, reminder: '07:00' },
  { title: 'Drink 3L Water', icon: 'droplet', xp: 20, reminder: null },
  { title: 'Study AI/ML', icon: 'book', xp: 40, reminder: '19:00' },
  { title: 'Read 10 Pages', icon: 'book', xp: 20, reminder: '22:00' },
  { title: 'Meditation', icon: 'lotus', xp: 30, reminder: null },
];

/** Small deterministic PRNG so every fresh demo looks the same. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SeedData {
  habits: Habit[];
  records: DailyRecord[];
  profile: UserProfile;
}

/**
 * Builds 90 days of history before `today` for five daily habits.
 * The last 8 days before today are fully completed, the day before them has a miss,
 * and the completed XP sums to exactly Level 12 with 1,250 of 1,500 XP.
 */
export function buildSeed(userId: string, today: IsoDate, timezone: string): SeedData {
  const start = addDays(today, -SEED_HISTORY_DAYS);
  const createdAt = new Date().toISOString();

  const habits: Habit[] = SEED_HABITS.map((h, i) => ({
    id: `seed-habit-${i + 1}`,
    userId,
    title: h.title,
    icon: h.icon,
    xpReward: h.xp,
    startDate: start,
    repeat: { type: 'DAILY' },
    reminderTime: h.reminder,
    isArchived: false,
    archivedOn: null,
    createdAt,
  }));

  const days = dateRange(start, addDays(today, -1));
  const streakStart = addDays(today, -SEED_STREAK_DAYS);
  const breakDay = addDays(streakStart, -1);

  // completed[dayIndex][habitIndex]
  const completed = days.map(() => habits.map(() => true));
  const maxXp = days.length * habits.reduce((s, h) => s + h.xpReward, 0);
  let toRemove = maxXp - SEED_TOTAL_XP;

  // Break the streak right before the 8-day run.
  const breakIdx = days.indexOf(breakDay);
  completed[breakIdx][0] = false;
  toRemove -= habits[0].xpReward;

  // Candidate misses: every (day, habit) before the break day, in shuffled order.
  const rand = mulberry32(12);
  const candidates: [number, number][] = [];
  for (let d = 0; d < breakIdx; d += 1) {
    for (let h = 0; h < habits.length; h += 1) candidates.push([d, h]);
  }
  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  for (const [d, h] of candidates) {
    if (toRemove <= 0) break;
    const xp = habits[h].xpReward;
    if (xp <= toRemove && toRemove - xp !== 10) {
      completed[d][h] = false;
      toRemove -= xp;
    }
  }
  if (toRemove !== 0) {
    throw new Error(`Seed XP could not be balanced; ${toRemove} XP left over.`);
  }

  const records: DailyRecord[] = [];
  days.forEach((date, d) => {
    habits.forEach((habit, h) => {
      const done = completed[d][h];
      const hour = 6 + ((d + h * 3) % 15);
      records.push({
        id: `seed-rec-${date}-${h + 1}`,
        userId,
        date,
        habitId: habit.id,
        status: done ? 'COMPLETED' : 'MISSED',
        completedAt: done ? `${date}T${String(hour).padStart(2, '0')}:15:00.000Z` : null,
        habitTitleSnapshot: habit.title,
        xpAwarded: done ? habit.xpReward : 0,
      });
    });
  });

  const profile: UserProfile = {
    userId,
    playerName: SEED_PLAYER_NAME,
    totalXp: SEED_TOTAL_XP,
    level: 12,
    currentStreak: SEED_STREAK_DAYS,
    longestStreak: SEED_STREAK_DAYS,
    morningReminderTime: '08:00',
    eveningStreakAlertTime: '20:30',
    notificationsEnabled: true,
    timezone,
    unlockedAchievements: [],
  };

  return { habits, records, profile };
}
