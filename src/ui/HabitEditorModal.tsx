import { useState, type FormEvent } from 'react';
import { HabitValidationError } from '../data/LocalRepository';
import { validateHabitInput } from '../domain/validation';
import type { Habit, HabitInput, RepeatRule, RepeatType } from '../domain/types';
import { errorText, Modal, PixelButton, toast } from './common';
import { habitIconLabel, PIXEL_ICON_KEYS, PixelIcon } from './pixel/PixelIcon';
import { playSfx } from './sound';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const REPEAT_LABELS: Record<RepeatType, string> = {
  DAILY: 'Daily',
  SPECIFIC_WEEKDAYS: 'Weekdays',
  X_DAYS_PER_WEEK: 'X / week',
  CUSTOM: 'Days of month',
};

interface Props {
  habit: Habit | null;
  today: string;
  onSave: (input: HabitInput, id?: string) => Promise<unknown>;
  onArchive: (id: string) => Promise<unknown>;
  onClose: () => void;
}

export function HabitEditorModal({ habit, today, onSave, onArchive, onClose }: Props) {
  const [title, setTitle] = useState(habit?.title ?? '');
  const [icon, setIcon] = useState(habit?.icon ?? 'dumbbell');
  const [xp, setXp] = useState(String(habit?.xpReward ?? 25));
  const [startDate, setStartDate] = useState(habit?.startDate ?? today);
  const [repeatType, setRepeatType] = useState<RepeatType>(habit?.repeat.type ?? 'DAILY');
  const [weekdays, setWeekdays] = useState<number[]>(
    habit?.repeat.type === 'SPECIFIC_WEEKDAYS' ? habit.repeat.weekdays : [1, 3, 5],
  );
  const [timesPerWeek, setTimesPerWeek] = useState(
    habit?.repeat.type === 'X_DAYS_PER_WEEK' ? habit.repeat.timesPerWeek : 3,
  );
  const [daysOfMonth, setDaysOfMonth] = useState(
    habit?.repeat.type === 'CUSTOM' ? habit.repeat.daysOfMonth.join(', ') : '1, 15',
  );
  const [reminder, setReminder] = useState(habit?.reminderTime ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  function buildRepeat(): RepeatRule | string {
    switch (repeatType) {
      case 'DAILY':
        return { type: 'DAILY' };
      case 'SPECIFIC_WEEKDAYS':
        return weekdays.length === 0
          ? 'Pick at least one weekday.'
          : { type: 'SPECIFIC_WEEKDAYS', weekdays: [...weekdays].sort() };
      case 'X_DAYS_PER_WEEK':
        return { type: 'X_DAYS_PER_WEEK', timesPerWeek };
      case 'CUSTOM': {
        const days = [...new Set(daysOfMonth.split(/[\s,]+/).filter(Boolean).map(Number))];
        if (days.length === 0 || days.some((d) => !Number.isInteger(d) || d < 1 || d > 31)) {
          return 'Enter day numbers from 1 to 31, separated by commas.';
        }
        return { type: 'CUSTOM', daysOfMonth: days.sort((a, b) => a - b) };
      }
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const repeat = buildRepeat();
    const input: HabitInput = {
      title,
      icon,
      xpReward: Number(xp),
      startDate,
      repeat: typeof repeat === 'string' ? { type: 'DAILY' } : repeat,
      reminderTime: reminder === '' ? null : reminder,
    };
    const next: Record<string, string> = {};
    const v = validateHabitInput(input);
    if (!v.ok) for (const err of v.errors) next[err.field] = err.message;
    if (typeof repeat === 'string') next.repeat = repeat;
    setErrors(next);
    if (Object.keys(next).length > 0) {
      playSfx('error');
      return;
    }

    setSaving(true);
    try {
      await onSave(input, habit?.id);
      playSfx('success');
      toast(habit ? 'Quest updated.' : 'New quest added!');
      onClose();
    } catch (err) {
      if (err instanceof HabitValidationError) {
        setErrors(Object.fromEntries(err.errors.map((x) => [x.field, x.message])));
      } else {
        toast(errorText(err), 'error');
      }
    } finally {
      setSaving(false);
    }
  }

  async function archive() {
    if (!habit) return;
    if (!window.confirm(`Archive "${habit.title}"? Past records stay in your history.`)) return;
    try {
      await onArchive(habit.id);
      toast('Quest archived.');
      onClose();
    } catch (err) {
      toast(errorText(err), 'error');
    }
  }

  const field = 'w-full border-4 border-frame bg-page px-2 py-1.5 text-sm text-ink';
  const label = 'mb-1 block font-pixel text-[12px]';

  return (
    <Modal title={habit ? 'Edit Quest' : 'New Quest'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div>
          <label htmlFor="habit-title" className={label}>
            Title
          </label>
          <input
            id="habit-title"
            className={field}
            value={title}
            maxLength={160}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Morning Run"
            aria-invalid={Boolean(errors.title)}
          />
          <FieldError text={errors.title} />
        </div>

        <fieldset>
          <legend className={label}>Icon</legend>
          <div className="flex flex-wrap gap-2">
            {PIXEL_ICON_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                aria-label={habitIconLabel(k)}
                title={habitIconLabel(k)}
                aria-pressed={icon === k}
                onClick={() => setIcon(k)}
                className={`flex h-11 w-11 items-center justify-center border-4 ${
                  icon === k ? 'border-progress bg-card' : 'border-frame bg-page'
                }`}
              >
                <PixelIcon icon={k} size={24} />
              </button>
            ))}
          </div>
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="habit-xp" className={label}>
              XP Reward
            </label>
            <input
              id="habit-xp"
              type="number"
              min={1}
              max={500}
              className={field}
              value={xp}
              onChange={(e) => setXp(e.target.value)}
              aria-invalid={Boolean(errors.xpReward)}
            />
            <FieldError text={errors.xpReward} />
          </div>
          <div>
            <label htmlFor="habit-start" className={label}>
              Start Date
            </label>
            <input
              id="habit-start"
              type="date"
              className={field}
              value={startDate}
              onChange={(e) => e.target.value && setStartDate(e.target.value)}
            />
          </div>
        </div>

        <fieldset>
          <legend className={label}>Repeat</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(REPEAT_LABELS) as RepeatType[]).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={repeatType === t}
                onClick={() => setRepeatType(t)}
                className={`border-2 border-frame px-2 py-1 text-sm ${
                  repeatType === t ? 'bg-progress text-card' : 'bg-page'
                }`}
              >
                {REPEAT_LABELS[t]}
              </button>
            ))}
          </div>
          <div className="mt-2">
            {repeatType === 'SPECIFIC_WEEKDAYS' ? (
              <div className="flex flex-wrap gap-1">
                {WEEKDAYS.map((d, i) => {
                  const on = weekdays.includes(i);
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setWeekdays((w) => (on ? w.filter((x) => x !== i) : [...w, i]))
                      }
                      className={`w-11 border-2 border-frame py-1 text-xs ${on ? 'bg-progress text-card' : 'bg-page'}`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            ) : null}
            {repeatType === 'X_DAYS_PER_WEEK' ? (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="range"
                  min={1}
                  max={7}
                  value={timesPerWeek}
                  onChange={(e) => setTimesPerWeek(Number(e.target.value))}
                />
                <span className="font-pixel text-[13px]">{timesPerWeek}× per week</span>
              </label>
            ) : null}
            {repeatType === 'CUSTOM' ? (
              <input
                aria-label="Days of month"
                className={field}
                value={daysOfMonth}
                onChange={(e) => setDaysOfMonth(e.target.value)}
                placeholder="1, 15, 28"
              />
            ) : null}
          </div>
          <FieldError text={errors.repeat} />
        </fieldset>

        <div>
          <label htmlFor="habit-reminder" className={label}>
            Reminder (optional)
          </label>
          <div className="flex gap-2">
            <input
              id="habit-reminder"
              type="time"
              className={field}
              value={reminder}
              onChange={(e) => setReminder(e.target.value)}
            />
            {reminder ? (
              <PixelButton onClick={() => setReminder('')}>Clear</PixelButton>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          {habit ? (
            <PixelButton tone="danger" onClick={archive}>
              Archive
            </PixelButton>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <PixelButton onClick={onClose}>Cancel</PixelButton>
            <PixelButton tone="primary" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </PixelButton>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function FieldError({ text }: { text?: string }) {
  return text ? (
    <p role="alert" className="mt-1 text-sm text-[#b23a2b]">
      {text}
    </p>
  ) : null;
}
