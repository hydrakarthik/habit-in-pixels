import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { addDays, toIsoDate } from '../domain/dates';
import type { HabitInput, RepeatRule } from '../domain/types';
import { NEW_PLAYER_NAME, repeatFromRow, repeatToRow, SupabaseRepository } from './SupabaseRepository';

describe('repeat rule mapping', () => {
  const rules: RepeatRule[] = [
    { type: 'DAILY' },
    { type: 'SPECIFIC_WEEKDAYS', weekdays: [1, 3, 5] },
    { type: 'X_DAYS_PER_WEEK', timesPerWeek: 4 },
    { type: 'CUSTOM', daysOfMonth: [1, 15, 31] },
  ];
  it.each(rules)('round-trips $type', (rule) => {
    expect(repeatFromRow(repeatToRow(rule))).toEqual(rule);
  });
});

/**
 * Runs against a real Supabase stack. Start it with `npx supabase start`, then:
 *   $env:SUPABASE_IT_URL='http://127.0.0.1:54321'; $env:SUPABASE_IT_KEY='<publishable key>'; npm test
 * Skipped when the variables are not set. Each run signs up fresh throwaway accounts.
 */
// Vitest runs in Node. The app's tsconfig has no Node types, so read process.env loosely.
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const url = env.SUPABASE_IT_URL;
const key = env.SUPABASE_IT_KEY;

function newRepo() {
  const sb = createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } });
  return { sb, repo: new SupabaseRepository(sb) };
}

async function signedUpRepo() {
  const { sb, repo } = newRepo();
  const email = `it-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  await repo.signUp(email, 'test-password-123');
  return { sb, repo, email };
}

const habitInput = (today: string): HabitInput => ({
  title: 'Drink water',
  icon: 'droplet',
  xpReward: 40,
  startDate: addDays(today, -10),
  repeat: { type: 'DAILY' },
  reminderTime: '09:30',
});

describe.skipIf(!url || !key)('SupabaseRepository against a live stack', () => {
  const today = toIsoDate(new Date());

  it('starts a new account empty, with a fresh profile', async () => {
    const { repo, email } = await signedUpRepo();
    const session = await repo.getSession();
    expect(session).toMatchObject({ email, mode: 'cloud' });
    expect(await repo.listHabits({ includeArchived: true })).toEqual([]);
    expect(await repo.listRecords('0000-01-01', '9999-12-31')).toEqual([]);
    const profile = await repo.getProfile();
    expect(profile).toMatchObject({ playerName: NEW_PLAYER_NAME, totalXp: 0, level: 1, currentStreak: 0 });
    expect(profile.unlockedAchievements).toEqual([]);
  });

  it('saves habits and completions, and the trigger keeps total XP in step', async () => {
    const { repo } = await signedUpRepo();
    await repo.getProfile();
    const habit = await repo.saveHabit(habitInput(today));
    expect(habit).toMatchObject({ title: 'Drink water', xpReward: 40, reminderTime: '09:30', repeat: { type: 'DAILY' } });

    const done = await repo.setCompletion(habit.id, today, true, new Date());
    expect(done).toMatchObject({ status: 'COMPLETED', xpAwarded: 40, habitTitleSnapshot: 'Drink water' });
    expect((await repo.getProfile()).totalXp).toBe(40);

    const undone = await repo.setCompletion(habit.id, today, false, new Date());
    expect(undone).toMatchObject({ id: done.id, status: 'SCHEDULED_PENDING', xpAwarded: 0, completedAt: null });
    expect((await repo.getProfile()).totalXp).toBe(0);

    await expect(repo.setCompletion(habit.id, addDays(today, 1), true, new Date())).rejects.toThrow(/Future/);
    await expect(repo.setCompletion(habit.id, addDays(today, -9), true, new Date())).rejects.toThrow(/closed/);

    const renamed = await repo.saveHabit({ ...habitInput(today), title: 'Drink 2L water' }, habit.id);
    expect(renamed.title).toBe('Drink 2L water');
    await repo.archiveHabit(habit.id, today);
    expect(await repo.listHabits()).toEqual([]);
    expect(await repo.listHabits({ includeArchived: true })).toHaveLength(1);
  });

  it('saves reminder settings and progress on the profile', async () => {
    const { repo } = await signedUpRepo();
    const p = await repo.updateReminderSettings({ morningReminderTime: '07:15', notificationsEnabled: true });
    expect(p).toMatchObject({ morningReminderTime: '07:15', notificationsEnabled: true });
    const q = await repo.updateProgress({ longestStreak: 3, unlockedAchievements: ['first-quest'] });
    expect(q).toMatchObject({ longestStreak: 3, unlockedAchievements: ['first-quest'] });
  });

  it("never shows one account's data to another", async () => {
    const a = await signedUpRepo();
    const habit = await a.repo.saveHabit(habitInput(today));
    await a.repo.setCompletion(habit.id, today, true, new Date());

    const b = await signedUpRepo();
    expect(await b.repo.listHabits({ includeArchived: true })).toEqual([]);
    expect(await b.repo.listRecords('0000-01-01', '9999-12-31')).toEqual([]);
    await expect(b.repo.setCompletion(habit.id, today, true, new Date())).rejects.toThrow(/not found/);
  });

  it('loads more than one API page of records', async () => {
    const { sb, repo } = await signedUpRepo();
    const session = (await repo.getSession())!;
    const h1 = await repo.saveHabit(habitInput(today));
    const h2 = await repo.saveHabit({ ...habitInput(today), title: 'Read' });
    const rows = [h1, h2].flatMap((h) =>
      Array.from({ length: 600 }, (_, i) => ({
        user_id: session.userId,
        habit_id: h.id,
        date: addDays(today, -i),
        status: 'MISSED',
        habit_title_snapshot: h.title,
        xp_awarded: 0,
      })),
    );
    const { error } = await sb.from('daily_records').insert(rows);
    expect(error).toBeNull();
    const records = await repo.listRecords('0000-01-01', '9999-12-31');
    expect(records).toHaveLength(1200);
    expect(new Set(records.map((r) => r.id)).size).toBe(1200);
  }, 60_000);

  it('signs out', async () => {
    const { repo } = await signedUpRepo();
    await repo.signOut();
    expect(await repo.getSession()).toBeNull();
  });
});
