import { useEffect, useRef } from 'react';
import { summarizeDay } from '../domain/streaks';
import type { PlannedReminder } from '../reminders/decide';
import { dueReminders, markSent, readSent } from '../reminders/localSchedule';
import { deliverNotification } from './NotificationBanner';
import type { QuestStore } from './useQuestStore';

const TICK_MS = 20_000;

/**
 * Checks for due reminders every 20 seconds while the app is open, and when the app comes back
 * to the foreground. Each reminder is delivered once per day on this device.
 */
export function useReminderScheduler(store: QuestStore): void {
  const latest = useRef(store);
  latest.current = store;

  useEffect(() => {
    const tick = () => {
      const { profile, habits, records, today, derived } = latest.current;
      if (!profile) return;
      const now = new Date();
      const sent = readSent(today);
      const due = dueReminders(profile, habits, records, now, sent);
      if (due.length === 0) return;
      markSent(sent, due);
      const pending = due[0] ? countPending(latest.current, due[0].localDate) : 0;
      for (const r of due) void deliverNotification(messageFor(r, latest.current, pending, derived.streaks.current));
    };
    tick();
    const id = window.setInterval(tick, TICK_MS);
    const onVisible = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
}

function countPending(store: QuestStore, date: string): number {
  const s = summarizeDay(store.habits, store.index, date, date);
  return s.scheduled - s.completed;
}

function messageFor(r: PlannedReminder, store: QuestStore, pending: number, streak: number) {
  if (r.kind === 'MORNING') {
    return {
      kind: 'MORNING' as const,
      icon: 'sun',
      title: 'Daily Quests Ready!',
      body: `${pending} quest${pending === 1 ? '' : 's'} await, adventurer.`,
    };
  }
  if (r.kind === 'EVENING') {
    return {
      kind: 'EVENING' as const,
      icon: 'flame',
      title: 'Your streak is in danger!',
      body: `${pending} quest${pending === 1 ? '' : 's'} left today. Keep your ${streak}-day streak alive!`,
    };
  }
  const habit = store.habits.find((h) => h.id === r.refId);
  return {
    kind: 'HABIT' as const,
    icon: habit?.icon ?? 'star',
    title: `Time for ${habit?.title ?? 'your quest'}`,
    body: `+${habit?.xpReward ?? 0} XP is waiting for you.`,
  };
}
