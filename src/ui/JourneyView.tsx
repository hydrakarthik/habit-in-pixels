import { useMemo } from 'react';
import { statsForRange } from '../domain/analytics';
import { formatLongDate } from '../domain/dates';
import { TROPHIES } from '../domain/trophies';
import { SectionTitle } from './common';
import { PixelFrame } from './pixel/PixelFrame';
import { PixelIcon } from './pixel/PixelIcon';
import type { QuestStore } from './useQuestStore';

export function JourneyView({ store }: { store: QuestStore }) {
  const { habits, records, today, derived, profile } = store;
  const lifetime = useMemo(
    () => statsForRange(habits, records, derived.start, today, today),
    [habits, records, derived.start, today],
  );
  const active = habits.filter((h) => !h.isArchived).length;
  const archived = habits.length - active;

  const items = [
    { label: 'Adventure began', value: formatLongDate(derived.start) },
    { label: 'Current level', value: `LV ${derived.level.level}` },
    { label: 'Total XP', value: derived.xp.toLocaleString('en-US') },
    { label: 'Quests cleared', value: String(derived.completedQuests) },
    {
      label: 'Lifetime consistency',
      value: lifetime.consistency === null ? 'No data yet' : `${Math.round(lifetime.consistency * 100)}%`,
    },
    { label: 'Longest streak', value: `${Math.max(derived.streaks.longest, profile?.longestStreak ?? 0)} days` },
    { label: 'Current streak', value: `${derived.streaks.current} days` },
    { label: 'Active / archived quests', value: `${active} / ${archived}` },
  ];

  return (
    <PixelFrame variant="wood">
      <SectionTitle>Lifetime Journey</SectionTitle>
      <dl className="grid grid-cols-1 gap-2 @2xl:grid-cols-2">
        {items.map((it) => (
          <div key={it.label} className="flex items-center justify-between gap-2 border-2 border-frame bg-page px-3 py-2">
            <dt className="text-sm opacity-80">{it.label}</dt>
            <dd className="font-pixel text-[13px]">{it.value}</dd>
          </div>
        ))}
      </dl>
    </PixelFrame>
  );
}

export function TrophiesView({ store }: { store: QuestStore }) {
  const unlocked = new Set(store.profile?.unlockedAchievements ?? []);
  const { stats } = store.derived;
  const progress: Record<string, string> = {
    FLAME_7: `${Math.min(stats.longestStreak, 7)} / 7 days`,
    QUESTS_100: `${Math.min(stats.completedQuests, 100)} / 100`,
    MONTHLY_90: `best ${Math.round(stats.bestMonthlyConsistency * 100)}%`,
    HYDRATION_HERO: `${Math.min(stats.hydrationDays, 30)} / 30 days`,
  };

  return (
    <PixelFrame variant="wood">
      <SectionTitle>Trophies</SectionTitle>
      <ul className="grid grid-cols-2 gap-3 @3xl:grid-cols-4">
        {TROPHIES.map((t) => {
          const on = unlocked.has(t.id);
          return (
            <li
              key={t.id}
              aria-label={`${t.name}, ${on ? 'unlocked' : 'locked'}`}
              className={`flex flex-col items-center gap-2 border-4 p-3 text-center ${
                on ? 'border-[#d98e1f] bg-card' : 'border-frame bg-page'
              }`}
            >
              <div
                className={`flex h-14 w-14 items-center justify-center border-4 ${
                  on ? 'border-[#d98e1f] bg-[#fff2cc] text-[#d98e1f]' : 'border-frame bg-card'
                }`}
              >
                <PixelIcon
                  icon={t.icon}
                  size={32}
                  className={on ? 'text-[#c46a12]' : 'opacity-40 brightness-0'}
                />
              </div>
              <p className="font-pixel text-[12px] leading-relaxed">{on ? t.name : '???'}</p>
              <p className="text-xs opacity-75">{t.description}</p>
              <p className="font-pixel text-[11px]">{on ? 'UNLOCKED' : progress[t.id]}</p>
            </li>
          );
        })}
      </ul>
    </PixelFrame>
  );
}
