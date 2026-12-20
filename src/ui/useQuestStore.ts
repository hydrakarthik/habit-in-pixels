import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppSession, QuestRepository } from '../data/QuestRepository';
import { bestMonthlyConsistency } from '../domain/analytics';
import { todayIso } from '../domain/dates';
import { levelFromTotalXp } from '../domain/progression';
import { computeStreaks, dayOutcomes, earliestStart, indexRecords } from '../domain/streaks';
import { mergeUnlocked, type LifetimeStats } from '../domain/trophies';
import type { DailyRecord, Habit, HabitInput, IsoDate, UserProfile } from '../domain/types';
import { totalXp } from '../domain/xp';

const ALL_FROM = '0000-01-01';
const ALL_TO = '9999-12-31';

/** Loads session, habits, records, and profile from a repository and keeps them fresh on change events. */
export function useQuestStore(repo: QuestRepository) {
  const [session, setSession] = useState<AppSession | null | undefined>(undefined);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [records, setRecords] = useState<DailyRecord[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [today, setToday] = useState<IsoDate>(() => todayIso());

  // Results from a repository that is no longer active are dropped.
  const activeRepo = useRef(repo);
  activeRepo.current = repo;

  const reload = useCallback(async () => {
    const s = await repo.getSession();
    if (activeRepo.current !== repo) return;
    if (s === null) {
      setSession(null);
      setHabits([]);
      setRecords([]);
      setProfile(null);
      return;
    }
    const [h, r, p] = await Promise.all([
      repo.listHabits({ includeArchived: true }),
      repo.listRecords(ALL_FROM, ALL_TO),
      repo.getProfile(),
    ]);
    if (activeRepo.current !== repo) return;
    setSession(s);
    setHabits(h);
    setRecords(r);
    setProfile(p);
  }, [repo]);

  useEffect(() => {
    // A new repository (demo <-> cloud) must not show the previous one's data, even briefly.
    setSession(undefined);
    setHabits([]);
    setRecords([]);
    setProfile(null);
    void reload();
    const unsubscribe = repo.subscribe(() => void reload());
    return unsubscribe;
  }, [repo, reload]);

  // Roll the date over at midnight.
  useEffect(() => {
    const id = window.setInterval(() => setToday(todayIso()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const index = useMemo(() => indexRecords(records), [records]);

  const derived = useMemo(() => {
    const start = earliestStart(habits, today);
    const streaks = computeStreaks(dayOutcomes(habits, index, start, today));
    const xp = totalXp(records);
    const level = levelFromTotalXp(xp);
    const completedQuests = records.filter((r) => r.status === 'COMPLETED').length;
    const waterHabitIds = new Set(habits.filter((h) => h.icon === 'droplet').map((h) => h.id));
    const hydrationDays = new Set(
      records
        .filter((r) => r.status === 'COMPLETED' && waterHabitIds.has(r.habitId))
        .map((r) => r.date),
    ).size;
    const stats: LifetimeStats = {
      longestStreak: streaks.longest,
      completedQuests,
      bestMonthlyConsistency: bestMonthlyConsistency(habits, records, start, today),
      hydrationDays,
    };
    return { start, streaks, xp, level, completedQuests, stats };
  }, [habits, records, index, today]);

  // Write derived streaks and trophies back to the profile. Unlocked trophies are never removed.
  useEffect(() => {
    if (!profile) return;
    const unlocked = mergeUnlocked(profile.unlockedAchievements, derived.stats);
    const longest = Math.max(profile.longestStreak, derived.streaks.longest);
    if (
      profile.currentStreak !== derived.streaks.current ||
      profile.longestStreak !== longest ||
      unlocked.length !== profile.unlockedAchievements.length
    ) {
      void repo.updateProgress({
        currentStreak: derived.streaks.current,
        longestStreak: longest,
        unlockedAchievements: unlocked,
      });
    }
  }, [profile, derived, repo]);

  const actions = useMemo(
    () => ({
      toggle: (habitId: string, date: IsoDate, completed: boolean) =>
        repo.setCompletion(habitId, date, completed, new Date()),
      saveHabit: (input: HabitInput, id?: string) => repo.saveHabit(input, id),
      archiveHabit: (id: string) => repo.archiveHabit(id, today),
      updateReminderSettings: repo.updateReminderSettings.bind(repo),
      updateProgress: repo.updateProgress.bind(repo),
      signOut: () => repo.signOut(),
    }),
    [repo, today],
  );

  return { session, habits, records, index, profile, today, derived, actions, reload };
}

export type QuestStore = ReturnType<typeof useQuestStore>;
