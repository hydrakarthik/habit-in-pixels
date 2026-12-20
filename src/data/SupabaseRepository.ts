import type { SupabaseClient } from '@supabase/supabase-js';
import { isDayClosed, toIsoDate } from '../domain/dates';
import { isScheduled } from '../domain/schedule';
import { validateHabitInput } from '../domain/validation';
import type {
  DailyRecord,
  Habit,
  HabitInput,
  IsoDate,
  RepeatRule,
  TimeOfDay,
  UserProfile,
} from '../domain/types';
import { friendlyError } from './friends';
import { HabitValidationError } from './LocalRepository';
import type {
  AppSession,
  ProgressPatch,
  QuestRepository,
  RepoEvent,
  ReminderSettingsPatch,
} from './QuestRepository';
import type { DailyRecordRow, HabitRow, UserProfileRow } from './schema';

/** PostgREST returns at most this many rows per request (api.max_rows in supabase/config.jsonc). */
const PAGE_SIZE = 1000;

/** Earliest date Postgres accepts. */
const MIN_DATE = '0001-01-01';

/** Name given to a new account's profile. The column default in SQL is the demo player's name. */
export const NEW_PLAYER_NAME = 'Player';

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

/** Postgres `time` comes back as HH:MM:SS. The domain uses HH:MM. */
function toTimeOfDay(value: string): TimeOfDay {
  return value.slice(0, 5);
}

export function repeatToRow(repeat: RepeatRule): Pick<HabitRow, 'repeat_type' | 'repeat_days'> {
  switch (repeat.type) {
    case 'DAILY':
      return { repeat_type: 'DAILY', repeat_days: [] };
    case 'SPECIFIC_WEEKDAYS':
      return { repeat_type: 'SPECIFIC_WEEKDAYS', repeat_days: [...repeat.weekdays] };
    case 'X_DAYS_PER_WEEK':
      return { repeat_type: 'X_DAYS_PER_WEEK', repeat_days: [repeat.timesPerWeek] };
    case 'CUSTOM':
      return { repeat_type: 'CUSTOM', repeat_days: [...repeat.daysOfMonth] };
  }
}

export function repeatFromRow(row: Pick<HabitRow, 'repeat_type' | 'repeat_days'>): RepeatRule {
  switch (row.repeat_type) {
    case 'DAILY':
      return { type: 'DAILY' };
    case 'SPECIFIC_WEEKDAYS':
      return { type: 'SPECIFIC_WEEKDAYS', weekdays: [...row.repeat_days] };
    case 'X_DAYS_PER_WEEK':
      return { type: 'X_DAYS_PER_WEEK', timesPerWeek: row.repeat_days[0] ?? 1 };
    case 'CUSTOM':
      return { type: 'CUSTOM', daysOfMonth: [...row.repeat_days] };
  }
}

export function habitFromRow(row: HabitRow): Habit {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    icon: row.icon,
    xpReward: row.xp_reward,
    startDate: row.start_date,
    repeat: repeatFromRow(row),
    reminderTime: row.reminder_time ? toTimeOfDay(row.reminder_time) : null,
    isArchived: row.is_archived,
    archivedOn: row.archived_on,
    createdAt: row.created_at,
  };
}

export function recordFromRow(row: DailyRecordRow): DailyRecord {
  return {
    id: row.id,
    userId: row.user_id,
    date: row.date,
    habitId: row.habit_id,
    // UNSCHEDULED is never written (daily_records_written_status_check).
    status: row.status as DailyRecord['status'],
    completedAt: row.completed_at,
    habitTitleSnapshot: row.habit_title_snapshot,
    xpAwarded: row.xp_awarded,
  };
}

export function profileFromRow(row: UserProfileRow): UserProfile {
  return {
    userId: row.user_id,
    playerName: row.player_name,
    totalXp: row.total_xp,
    level: row.level,
    currentStreak: row.current_streak,
    longestStreak: row.longest_streak,
    morningReminderTime: toTimeOfDay(row.morning_reminder_time),
    eveningStreakAlertTime: toTimeOfDay(row.evening_streak_alert_time),
    notificationsEnabled: row.notifications_enabled,
    timezone: row.timezone,
    unlockedAchievements: row.unlocked_achievements ?? [],
  };
}

function detectTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

/**
 * Cloud Mode repository. Each signed-in account reads and writes only its own rows (RLS).
 * total_xp and level are also kept by the recompute_profile trigger on daily_records.
 */
export class SupabaseRepository implements QuestRepository {
  private readonly listeners = new Set<(event: RepoEvent) => void>();

  constructor(private readonly sb: SupabaseClient) {
    sb.auth.onAuthStateChange((event) => {
      if (event === 'TOKEN_REFRESHED') return;
      // Listeners call auth methods. Deferring avoids the supabase-js deadlock inside this callback.
      setTimeout(() => this.emit({ type: 'session' }), 0);
    });
  }

  async getSession(): Promise<AppSession | null> {
    const { data } = await this.sb.auth.getSession();
    const user = data.session?.user;
    return user ? { userId: user.id, email: user.email ?? null, mode: 'cloud' } : null;
  }

  async signIn(email: string, password: string): Promise<AppSession> {
    const { error } = await this.sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw friendlyError(error);
    return this.requireSession();
  }

  async signUp(email: string, password: string): Promise<AppSession> {
    const { data, error } = await this.sb.auth.signUp({ email: email.trim(), password });
    if (error) throw friendlyError(error);
    if (data.session === null) {
      throw new Error('Account created! Open the confirmation link in your email, then sign in.');
    }
    return this.requireSession();
  }

  async signOut(): Promise<void> {
    const { error } = await this.sb.auth.signOut();
    if (error) throw friendlyError(error);
  }

  async listHabits(opts?: { includeArchived?: boolean }): Promise<Habit[]> {
    let query = this.sb.from('habits').select('*').order('created_at', { ascending: true });
    if (!opts?.includeArchived) query = query.eq('is_archived', false);
    const { data, error } = await query;
    if (error) throw friendlyError(error);
    return (data as HabitRow[]).map(habitFromRow);
  }

  async saveHabit(input: HabitInput, existingId?: string): Promise<Habit> {
    const validation = validateHabitInput(input);
    if (!validation.ok) throw new HabitValidationError(validation.errors);

    const fields = {
      title: input.title.trim(),
      icon: input.icon,
      xp_reward: input.xpReward,
      start_date: input.startDate,
      ...repeatToRow(input.repeat),
      reminder_time: input.reminderTime,
    };

    const result =
      existingId === undefined
        ? await this.sb
            .from('habits')
            .insert({ ...fields, user_id: (await this.requireSession()).userId })
            .select()
            .single()
        : await this.sb.from('habits').update(fields).eq('id', existingId).select().single();
    if (result.error) throw friendlyError(result.error);
    this.emit({ type: 'habits' });
    return habitFromRow(result.data as HabitRow);
  }

  async archiveHabit(habitId: string, archiveOn: IsoDate): Promise<void> {
    const { error } = await this.sb
      .from('habits')
      .update({ is_archived: true, archived_on: archiveOn })
      .eq('id', habitId);
    if (error) throw friendlyError(error);
    this.emit({ type: 'habits' });
  }

  async listRecords(from: IsoDate, to: IsoDate): Promise<DailyRecord[]> {
    // Postgres has no year 0, and the store asks for "everything" with 0000-01-01.
    const lo = from < MIN_DATE ? MIN_DATE : from;
    const rows: DailyRecordRow[] = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await this.sb
        .from('daily_records')
        .select('*')
        .gte('date', lo)
        .lte('date', to)
        .order('date', { ascending: true })
        .order('id', { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);
      if (error) throw friendlyError(error);
      rows.push(...(data as DailyRecordRow[]));
      if (data.length < PAGE_SIZE) break;
    }
    return rows.map(recordFromRow);
  }

  async setCompletion(habitId: string, date: IsoDate, completed: boolean, now: Date): Promise<DailyRecord> {
    const habitRes = await this.sb.from('habits').select('*').eq('id', habitId).maybeSingle();
    if (habitRes.error) throw friendlyError(habitRes.error);
    if (!habitRes.data) throw new Error(`Habit ${habitId} was not found.`);
    const habit = habitFromRow(habitRes.data as HabitRow);

    if (!isScheduled(habit, date)) throw new Error(`Habit "${habit.title}" is not scheduled on ${date}.`);
    const today = toIsoDate(now);
    if (date > today) throw new Error('Future quests cannot be completed yet.');
    if (isDayClosed(date, today)) throw new Error('This day is closed. Records older than 7 days cannot change.');

    const existingRes = await this.sb
      .from('daily_records')
      .select('*')
      .eq('habit_id', habitId)
      .eq('date', date)
      .maybeSingle();
    if (existingRes.error) throw friendlyError(existingRes.error);
    const existing = existingRes.data as DailyRecordRow | null;

    const row = {
      user_id: habit.userId,
      date,
      habit_id: habitId,
      status: completed ? 'COMPLETED' : 'SCHEDULED_PENDING',
      completed_at: completed
        ? existing?.status === 'COMPLETED' && existing.completed_at
          ? existing.completed_at
          : now.toISOString()
        : null,
      habit_title_snapshot: existing?.habit_title_snapshot ?? habit.title,
      xp_awarded: completed ? habit.xpReward : 0,
    };
    const { data, error } = await this.sb
      .from('daily_records')
      .upsert(row, { onConflict: 'user_id,habit_id,date' })
      .select()
      .single();
    if (error) throw friendlyError(error);

    this.emit({ type: 'records', from: date, to: date });
    this.emit({ type: 'profile' });
    return recordFromRow(data as DailyRecordRow);
  }

  /** Same as LocalRepository for now. Snapshot logic arrives with task 2.20. */
  async freezePastDays(_today: IsoDate): Promise<void> {
    return;
  }

  /** Returns the profile, creating it with fresh defaults on an account's first visit. */
  async getProfile(): Promise<UserProfile> {
    const session = await this.requireSession();
    const found = await this.sb.from('user_profiles').select('*').eq('user_id', session.userId).maybeSingle();
    if (found.error) throw friendlyError(found.error);
    if (found.data) return profileFromRow(found.data as UserProfileRow);

    // ignoreDuplicates: a parallel first load, or the trigger, may have created the row already.
    const created = await this.sb
      .from('user_profiles')
      .upsert(
        { user_id: session.userId, player_name: NEW_PLAYER_NAME, timezone: detectTimezone() },
        { onConflict: 'user_id', ignoreDuplicates: true },
      );
    if (created.error) throw friendlyError(created.error);
    const again = await this.sb.from('user_profiles').select('*').eq('user_id', session.userId).single();
    if (again.error) throw friendlyError(again.error);
    return profileFromRow(again.data as UserProfileRow);
  }

  async updateReminderSettings(patch: ReminderSettingsPatch): Promise<UserProfile> {
    const row: Partial<UserProfileRow> = {};
    if (patch.notificationsEnabled !== undefined) row.notifications_enabled = patch.notificationsEnabled;
    if (patch.morningReminderTime !== undefined) row.morning_reminder_time = patch.morningReminderTime;
    if (patch.eveningStreakAlertTime !== undefined) row.evening_streak_alert_time = patch.eveningStreakAlertTime;
    if (patch.timezone !== undefined) row.timezone = patch.timezone;
    const updated = await this.updateProfileRow(row);
    this.emit({ type: 'profile' });
    return updated;
  }

  async updateProgress(patch: ProgressPatch): Promise<UserProfile> {
    const current = await this.getProfile();
    const merged: UserProfile = { ...current, ...patch };
    const changed = (Object.keys(patch) as (keyof ProgressPatch)[]).some(
      (k) => JSON.stringify(current[k]) !== JSON.stringify(merged[k]),
    );
    if (!changed) return current;

    const row: Partial<UserProfileRow> = {};
    if (patch.currentStreak !== undefined) row.current_streak = patch.currentStreak;
    if (patch.longestStreak !== undefined) row.longest_streak = patch.longestStreak;
    if (patch.unlockedAchievements !== undefined) row.unlocked_achievements = patch.unlockedAchievements;
    if (patch.playerName !== undefined) row.player_name = patch.playerName;
    const updated = await this.updateProfileRow(row);
    this.emit({ type: 'profile' });
    return updated;
  }

  async savePushSubscription(label: string, subscription: PushSubscriptionJSON): Promise<void> {
    const session = await this.requireSession();
    const { error } = await this.sb
      .from('push_subscriptions')
      .insert({ user_id: session.userId, device_label: label, subscription });
    if (error) throw friendlyError(error);
  }

  async removePushSubscription(id: string): Promise<void> {
    const { error } = await this.sb.from('push_subscriptions').delete().eq('id', id);
    if (error) throw friendlyError(error);
  }

  subscribe(listener: (event: RepoEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: RepoEvent): void {
    for (const listener of [...this.listeners]) listener(event);
  }

  private async updateProfileRow(row: Partial<UserProfileRow>): Promise<UserProfile> {
    const session = await this.requireSession();
    await this.getProfile(); // makes sure the row exists
    const { data, error } = await this.sb
      .from('user_profiles')
      .update(row)
      .eq('user_id', session.userId)
      .select()
      .single();
    if (error) throw friendlyError(error);
    return profileFromRow(data as UserProfileRow);
  }

  private async requireSession(): Promise<AppSession> {
    const session = await this.getSession();
    if (session === null) throw new Error('Sign in first.');
    return session;
  }
}
