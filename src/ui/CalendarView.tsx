import { useMemo, useState } from 'react';
import { addDays, daysInMonth, formatLongDate, weekdayOf } from '../domain/dates';
import { statusFor } from '../domain/status';
import { summarizeDay } from '../domain/streaks';
import { PixelButton, SectionTitle } from './common';
import { PixelFrame } from './pixel/PixelFrame';
import { PixelIcon } from './pixel/PixelIcon';
import type { QuestStore } from './useQuestStore';

/** Background for a completion ratio. Null means nothing was scheduled. */
function intensity(ratio: number | null): string {
  if (ratio === null) return 'var(--color-page)';
  if (ratio === 0) return 'color-mix(in srgb, var(--color-frame) 18%, var(--color-page))';
  const pct = Math.round(25 + ratio * 75);
  return `color-mix(in srgb, var(--color-progress) ${pct}%, var(--color-page))`;
}

export function Heatmap({ store, onPick }: { store: QuestStore; onPick?: (date: string) => void }) {
  const { habits, index, today } = store;

  const weeks = useMemo(() => {
    const first = addDays(today, -364);
    const gridStart = addDays(first, -weekdayOf(first));
    const cols: { date: string; ratio: number | null; inRange: boolean }[][] = [];
    for (let d = gridStart; d <= today; d = addDays(d, 1)) {
      if (weekdayOf(d) === 0) cols.push([]);
      const inRange = d >= first;
      const s = inRange ? summarizeDay(habits, index, d, today) : null;
      cols[cols.length - 1].push({
        date: d,
        inRange,
        ratio: s && s.scheduled > 0 ? s.completed / s.scheduled : null,
      });
    }
    return cols;
  }, [habits, index, today]);

  return (
    <PixelFrame variant="wood">
      <SectionTitle>365-Day Heatmap</SectionTitle>
      <div className="overflow-x-auto pb-1">
        <div className="flex gap-[3px]" role="grid" aria-label="Completion heatmap, last 365 days">
          {weeks.map((col, i) => (
            <div key={i} className="flex flex-col gap-[3px]" role="row">
              {col.map((c) => (
                <button
                  key={c.date}
                  type="button"
                  role="gridcell"
                  disabled={!c.inRange}
                  onClick={() => onPick?.(c.date)}
                  title={
                    c.inRange
                      ? `${c.date}: ${c.ratio === null ? 'no quests' : `${Math.round(c.ratio * 100)}%`}`
                      : undefined
                  }
                  aria-label={c.date}
                  className={`h-3 w-3 border border-frame/40 ${c.inRange ? '' : 'invisible'}`}
                  style={{ backgroundColor: intensity(c.ratio) }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 text-sm">
        Less
        {[null, 0, 0.3, 0.6, 1].map((r, i) => (
          <span key={i} className="h-3 w-3 border border-frame/40" style={{ backgroundColor: intensity(r) }} />
        ))}
        More
      </div>
    </PixelFrame>
  );
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function CalendarView({ store, onOpenDay }: { store: QuestStore; onOpenDay: (date: string) => void }) {
  const { habits, index, today } = store;
  const [cursor, setCursor] = useState(() => ({
    y: Number(today.slice(0, 4)),
    m: Number(today.slice(5, 7)) - 1,
  }));
  const [selected, setSelected] = useState(today);

  const cells = useMemo(() => {
    const first = `${cursor.y}-${String(cursor.m + 1).padStart(2, '0')}-01`;
    const lead = weekdayOf(first);
    const n = daysInMonth(cursor.y, cursor.m);
    const out: ({ date: string; ratio: number | null; future: boolean } | null)[] = Array(lead).fill(null);
    for (let i = 0; i < n; i += 1) {
      const date = addDays(first, i);
      const s = summarizeDay(habits, index, date, today);
      out.push({ date, future: date > today, ratio: s.scheduled > 0 ? s.completed / s.scheduled : null });
    }
    return out;
  }, [cursor, habits, index, today]);

  function shift(delta: number) {
    setCursor(({ y, m }) => {
      const t = m + delta;
      return { y: y + Math.floor(t / 12), m: ((t % 12) + 12) % 12 };
    });
  }

  const snapshot = habits
    .map((h) => {
      const rec = index.get(`${h.id}|${selected}`);
      return { h, rec, status: statusFor(h, selected, rec, today) };
    })
    .filter((x) => x.status !== 'UNSCHEDULED');

  return (
    <div className="flex flex-col gap-4">
      <Heatmap
        store={store}
        onPick={(d) => {
          setSelected(d);
          setCursor({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) - 1 });
        }}
      />
      <div className="grid gap-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <PixelFrame variant="wood">
          <SectionTitle
            right={
              <div className="flex gap-2">
                <PixelButton aria-label="Previous month" onClick={() => shift(-1)}>◀</PixelButton>
                <PixelButton aria-label="Next month" onClick={() => shift(1)}>▶</PixelButton>
              </div>
            }
          >
            {MONTHS[cursor.m]} {cursor.y}
          </SectionTitle>
          <div className="grid grid-cols-7 gap-1 text-center text-sm opacity-75">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((c, i) =>
              c === null ? (
                <span key={`e${i}`} />
              ) : (
                <button
                  key={c.date}
                  type="button"
                  onClick={() => setSelected(c.date)}
                  aria-pressed={selected === c.date}
                  className={`aspect-square border-2 text-xs ${
                    selected === c.date ? 'border-ink' : 'border-frame'
                  } ${c.date === today ? 'font-bold underline' : ''} ${c.future ? 'opacity-50' : ''}`}
                  style={{ backgroundColor: c.future ? 'var(--color-page)' : intensity(c.ratio) }}
                >
                  {Number(c.date.slice(8))}
                </button>
              ),
            )}
          </div>
        </PixelFrame>

        <PixelFrame variant="parchment">
          <SectionTitle
            right={
              selected <= today ? (
                <PixelButton onClick={() => onOpenDay(selected)}>Open</PixelButton>
              ) : null
            }
          >
            {formatLongDate(selected)}
          </SectionTitle>
          {snapshot.length === 0 ? (
            <p className="text-sm">No quests scheduled on this day.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {snapshot.map(({ h, rec, status }) => (
                <li key={h.id} className="flex items-center gap-2 text-sm">
                  <PixelIcon icon={h.icon} size={16} />
                  <span className="flex-1 truncate">{rec?.habitTitleSnapshot ?? h.title}</span>
                  <span
                    className={`px-1.5 py-0.5 font-pixel text-[11px] ${
                      status === 'COMPLETED'
                        ? 'bg-progress text-card'
                        : status === 'MISSED'
                          ? 'bg-[#b23a2b] text-[#fbf7ec]'
                          : 'bg-[#d98e1f] text-[#fbf7ec]'
                    }`}
                  >
                    {status === 'COMPLETED' ? 'Cleared' : status === 'MISSED' ? 'Missed' : 'Scheduled'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </PixelFrame>
      </div>
    </div>
  );
}
