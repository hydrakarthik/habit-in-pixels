import { useMemo, useState } from 'react';
import { PERIODS, periodStart, statsForRange, type Period } from '../domain/analytics';
import { SectionTitle } from './common';
import { PixelFrame } from './pixel/PixelFrame';
import type { QuestStore } from './useQuestStore';

export function AnalyticsView({ store, compact = false }: { store: QuestStore; compact?: boolean }) {
  const { habits, records, today, derived } = store;
  const [period, setPeriod] = useState<Period>('WEEK');

  const stats = useMemo(
    () => statsForRange(habits, records, periodStart(period, today, derived.start), today, today),
    [habits, records, period, today, derived.start],
  );

  return (
    <PixelFrame variant="wood">
      <SectionTitle>Analytics</SectionTitle>
      <div role="tablist" aria-label="Period" className="mb-4 flex flex-wrap gap-1">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            role="tab"
            type="button"
            aria-selected={period === p.id}
            onClick={() => setPeriod(p.id)}
            className={`border-2 border-frame px-2 py-1 text-xs ${
              period === p.id ? 'bg-progress text-card' : 'bg-page'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className={`grid gap-3 ${compact ? 'grid-cols-2' : 'grid-cols-2 @3xl:grid-cols-4'}`}>
        <Metric
          label="Consistency"
          value={stats.consistency === null ? 'No data yet' : `${Math.round(stats.consistency * 100)}%`}
          sub={`${stats.completed} / ${stats.scheduled} quests`}
        />
        <Metric label="Quests Cleared" value={String(stats.completed)} sub={`${stats.xpEarned.toLocaleString('en-US')} XP earned`} />
        <Metric
          label="Best Habit"
          value={stats.bestHabit ? stats.bestHabit.title : '—'}
          sub={stats.bestHabit ? `${Math.round(stats.bestHabit.ratio * 100)}% cleared` : 'No data yet'}
          small
        />
        <Metric label="Longest Streak" value={`${stats.longestStreak} days`} sub="in this period" />
      </div>

      {stats.consistency !== null ? (
        <div className="mt-4">
          <div className="h-4 border-4 border-frame bg-page">
            <div className="h-full bg-progress" style={{ width: `${Math.round(stats.consistency * 100)}%` }} />
          </div>
        </div>
      ) : null}
    </PixelFrame>
  );
}

function Metric({ label, value, sub, small }: { label: string; value: string; sub: string; small?: boolean }) {
  return (
    <div className="border-2 border-frame bg-page p-3">
      <p className="text-xs opacity-75">{label}</p>
      <p className={`mt-1 truncate ${small ? 'text-base font-semibold' : 'font-pixel text-sm'}`}>{value}</p>
      <p className="mt-1 text-xs opacity-75">{sub}</p>
    </div>
  );
}
