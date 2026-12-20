import { useState } from 'react';
import { addDays, formatLongDate, isDayClosed } from '../domain/dates';
import { statusFor } from '../domain/status';
import type { DayStatus, Habit } from '../domain/types';
import { errorText, PixelButton, SectionTitle, toast } from './common';
import { playSfx } from './sound';
import { PixelFrame } from './pixel/PixelFrame';
import { PixelIcon } from './pixel/PixelIcon';
import type { QuestStore } from './useQuestStore';

const STATUS_LABEL: Record<Exclude<DayStatus, 'UNSCHEDULED'>, string> = {
  SCHEDULED_PENDING: 'Pending',
  COMPLETED: 'Cleared',
  MISSED: 'Missed',
};

interface Props {
  store: QuestStore;
  date: string;
  onDateChange: (date: string) => void;
  onAdd: () => void;
  onEdit: (habit: Habit) => void;
}

export function TodayQuests({ store, date, onDateChange, onAdd, onEdit }: Props) {
  const { habits, index, today, actions } = store;
  const [floats, setFloats] = useState<{ id: number; habitId: string; xp: number }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const quests = habits
    .map((habit) => {
      const record = index.get(`${habit.id}|${date}`);
      return { habit, record, status: statusFor(habit, date, record, today) };
    })
    .filter((q) => q.status !== 'UNSCHEDULED');

  const done = quests.filter((q) => q.status === 'COMPLETED').length;
  const closed = isDayClosed(date, today);
  const isToday = date === today;

  async function toggle(habit: Habit, completed: boolean) {
    setBusy(habit.id);
    try {
      const rec = await actions.toggle(habit.id, date, completed);
      playSfx(completed ? 'coin' : 'undo');
      if (completed) {
        const id = Date.now() + Math.random();
        setFloats((f) => [...f, { id, habitId: habit.id, xp: rec.xpAwarded }]);
        window.setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 1100);
      }
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="quests-heading">
      <SectionTitle
        right={
          <PixelButton tone="primary" onClick={onAdd} className="shrink-0 whitespace-nowrap !px-2.5 !text-[11px]">
            + Add Quest
          </PixelButton>
        }
      >
        <span id="quests-heading">{isToday ? "Today's Quests" : 'Quests'}</span>
      </SectionTitle>

      <div className="mb-3 flex items-center gap-2">
        <PixelButton aria-label="Previous day" onClick={() => onDateChange(addDays(date, -1))}>
          ◀
        </PixelButton>
        <input
          type="date"
          value={date}
          max={today}
          onChange={(e) => e.target.value && onDateChange(e.target.value)}
          aria-label="Select date"
          title={formatLongDate(date)}
          className="min-w-0 flex-1 border-4 border-frame bg-card px-2 py-1 text-sm text-ink"
        />
        <PixelButton
          aria-label="Next day"
          disabled={date >= today}
          onClick={() => onDateChange(addDays(date, 1))}
        >
          ▶
        </PixelButton>
        {!isToday ? <PixelButton onClick={() => onDateChange(today)}>Today</PixelButton> : null}
        <span className="shrink-0 font-pixel text-[12px]" aria-label={`${done} of ${quests.length} cleared`}>
          {done}/{quests.length}
        </span>
      </div>

      {closed ? (
        <p className="mb-3 border-2 border-dashed border-frame px-3 py-2 text-sm">
          This day is closed. Records older than 7 days are read-only.
        </p>
      ) : null}

      {quests.length === 0 ? (
        <PixelFrame variant="parchment">
          <p className="text-sm">No quests scheduled for this day. Add a quest to begin your adventure.</p>
        </PixelFrame>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {quests.map(({ habit, record, status }) => {
            const completed = status === 'COMPLETED';
            const missed = status === 'MISSED';
            const xp = record?.xpAwarded || habit.xpReward;
            const title = record?.habitTitleSnapshot ?? habit.title;
            return (
              <li key={habit.id} className="relative">
                <div
                  className={`flex items-center gap-2.5 border-4 border-frame bg-card p-2 shadow-[3px_3px_0_0_var(--color-frame)] ${
                    completed ? 'opacity-90' : ''
                  }`}
                >
                  <button
                    type="button"
                    role="checkbox"
                    data-sfx="none"
                    aria-checked={completed}
                    aria-label={`Mark ${title} ${completed ? 'not done' : 'done'}`}
                    disabled={closed || busy === habit.id}
                    onClick={() => toggle(habit, !completed)}
                    className={`flex h-11 w-11 shrink-0 items-center justify-center border-4 border-frame disabled:cursor-not-allowed ${
                      completed ? 'quest-check bg-progress text-card' : 'bg-page'
                    }`}
                  >
                    {completed ? <span className="font-pixel text-base">✓</span> : null}
                  </button>
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-frame bg-page">
                    <PixelIcon icon={habit.icon} size={28} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-base font-semibold leading-tight ${completed ? 'line-through decoration-2' : ''}`}
                    >
                      {title}
                    </p>
                    {/* One line of small stats: XP, reminder time, status. */}
                    <p className="mt-1 flex items-center gap-2 overflow-hidden whitespace-nowrap font-pixel text-[10px] leading-none">
                      <span className="text-[#b5650a] dark:text-[#ffb74d]">+{xp} XP</span>
                      {habit.reminderTime ? <span className="opacity-75">⏰{habit.reminderTime}</span> : null}
                      {/* Pending is implied by the empty checkbox, so only Cleared and Missed get a label. */}
                      {status !== 'SCHEDULED_PENDING' ? (
                        <span className={completed ? 'text-progress' : 'text-[#e8590c]'}>
                          {STATUS_LABEL[status as keyof typeof STATUS_LABEL]}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  {!habit.isArchived ? (
                    <button
                      type="button"
                      aria-label={`Edit ${habit.title}`}
                      title="Edit"
                      onClick={() => onEdit(habit)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-frame bg-page"
                    >
                      <PixelIcon icon="pencil" size={18} />
                    </button>
                  ) : null}
                </div>
                {floats
                  .filter((f) => f.habitId === habit.id)
                  .map((f) => (
                    <span
                      key={f.id}
                      className="xp-float pointer-events-none absolute right-14 top-1 font-pixel text-xs text-progress"
                    >
                      +{f.xp} XP
                    </span>
                  ))}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
