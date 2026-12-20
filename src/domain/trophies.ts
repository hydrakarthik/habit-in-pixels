export type TrophyId = 'FLAME_7' | 'QUESTS_100' | 'MONTHLY_90' | 'HYDRATION_HERO';

export interface LifetimeStats {
  longestStreak: number;
  completedQuests: number;
  /** Best consistency in any calendar month, from 0 to 1. */
  bestMonthlyConsistency: number;
  /** Days on which a habit with the water (droplet) icon was completed. */
  hydrationDays: number;
}

export interface TrophyDef {
  id: TrophyId;
  name: string;
  description: string;
  icon: string;
  isMet: (s: LifetimeStats) => boolean;
}

export const TROPHIES: readonly TrophyDef[] = [
  {
    id: 'FLAME_7',
    name: '7-Day Flame',
    description: 'Keep a 7-day streak.',
    icon: 'flame',
    isMet: (s) => s.longestStreak >= 7,
  },
  {
    id: 'QUESTS_100',
    name: '100 Quests Cleared',
    description: 'Complete 100 quests.',
    icon: 'star',
    isMet: (s) => s.completedQuests >= 100,
  },
  {
    id: 'MONTHLY_90',
    name: '90% Monthly Consistency',
    description: 'Reach 90% consistency in a calendar month.',
    icon: 'lotus',
    isMet: (s) => s.bestMonthlyConsistency >= 0.9,
  },
  {
    id: 'HYDRATION_HERO',
    name: 'Hydration Hero',
    description: 'Complete a water quest on 30 days.',
    icon: 'droplet',
    isMet: (s) => s.hydrationDays >= 30,
  },
];

/** Trophies whose conditions hold for `stats`. */
export function unlockedTrophies(stats: LifetimeStats): TrophyId[] {
  return TROPHIES.filter((t) => t.isMet(stats)).map((t) => t.id);
}

/** Union of already unlocked trophies and newly met ones. Unlocked trophies are never removed. */
export function mergeUnlocked(previous: readonly string[], stats: LifetimeStats): string[] {
  const set = new Set(previous);
  for (const id of unlockedTrophies(stats)) set.add(id);
  return [...set];
}
