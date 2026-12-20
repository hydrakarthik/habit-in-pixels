import { validateHabitInput, type ValidationError } from '../domain/validation';
import { isScheduled } from '../domain/schedule';
import { levelFromTotalXp } from '../domain/progression';
import { totalXp } from '../domain/xp';
import { isDayClosed, toIsoDate } from '../domain/dates';
import { newId } from './id';
import type {
  DailyRecord,
  Habit,
  HabitInput,
  IsoDate,
  UserProfile,
} from '../domain/types';
import type {
  AppSession,
  ProgressPatch,
  QuestRepository,
  RepoEvent,
  ReminderSettingsPatch,
} from './QuestRepository';

/** Prefix for every LocalStorage key this adapter writes. */
export const STORAGE_PREFIX = 'lifequest:';

export const STORAGE_KEYS = {
  session: `${STORAGE_PREFIX}session`,
  habits: `${STORAGE_PREFIX}habits`,
  records: `${STORAGE_PREFIX}records`,
  profile: `${STORAGE_PREFIX}profile`,
  pushSubscriptions: `${STORAGE_PREFIX}push-subscriptions`,
} as const;

const DEMO_USER_ID = 'demo-player';

/** A push subscription saved on this device in Demo Mode. */
export interface LocalPushSubscription {
  id: string;
  deviceLabel: string;
  subscription: PushSubscriptionJSON;
  createdAt: string;
}

/** Thrown by saveHabit when the input fails validateHabitInput. */
export class HabitValidationError extends Error {
  readonly errors: ValidationError[];

  constructor(errors: ValidationError[]) {
    super(errors.map((e) => e.message).join(' '));
    this.name = 'HabitValidationError';
    this.errors = errors;
  }
}

function readJson<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value));
}

/** Quest ids written by the sample data that older versions put on the device. */
const OLD_SAMPLE_HABIT_PREFIX = 'seed-habit-';

/** Other keys that held sample content: notification history and sent-reminder markers. */
const DEVICE_HISTORY_KEYS = [`${STORAGE_PREFIX}inbox`, `${STORAGE_PREFIX}sent-reminders`] as const;

/**
 * Older versions filled Demo Mode with 90 days of sample history. If that sample data is still on
 * this device, it is deleted with everything built on top of it, so the player starts clean.
 */
function removeOldSampleData(): void {
  const habits = readJson<Habit[]>(STORAGE_KEYS.habits, []);
  if (!habits.some((h) => h.id.startsWith(OLD_SAMPLE_HABIT_PREFIX))) return;
  for (const key of [...Object.values(STORAGE_KEYS), ...DEVICE_HISTORY_KEYS]) localStorage.removeItem(key);
}

function detectTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

/**
 * Demo-mode repository. Stores every table as a JSON array or object under `lifequest:` keys.
 * Habits are archived, never removed, so existing records keep a valid habit reference.
 */
export class LocalRepository implements QuestRepository {
  private readonly listeners = new Set<(event: RepoEvent) => void>();

  constructor() {
    removeOldSampleData();
  }

  /** Starts a session without an account. A new player starts with no quests and no progress. */
  async startDemo(): Promise<AppSession> {
    const session: AppSession = { userId: DEMO_USER_ID, email: null, mode: 'demo' };
    writeJson(STORAGE_KEYS.session, session);
    this.emit({ type: 'session' });
    return session;
  }

  async getSession(): Promise<AppSession | null> {
    return readJson<AppSession | null>(STORAGE_KEYS.session, null);
  }

  async signIn(_email: string, _password: string): Promise<AppSession> {
    throw new Error('Sign-in needs Cloud Mode. Demo Mode has no accounts.');
  }

  async signUp(_email: string, _password: string): Promise<AppSession> {
    throw new Error('Sign-up needs Cloud Mode. Demo Mode has no accounts.');
  }

  async signOut(): Promise<void> {
    const session = readJson<AppSession | null>(STORAGE_KEYS.session, null);
    if (session !== null && session.mode !== 'demo') {
      throw new Error('LocalRepository can only sign out of a demo session.');
    }
    localStorage.removeItem(STORAGE_KEYS.session);
    this.emit({ type: 'session' });
  }

  async listHabits(opts?: { includeArchived?: boolean }): Promise<Habit[]> {
    const habits = this.readHabits();
    return opts?.includeArchived ? habits : habits.filter((h) => !h.isArchived);
  }

  async saveHabit(input: HabitInput, existingId?: string): Promise<Habit> {
    const validation = validateHabitInput(input);
    if (!validation.ok) {
      throw new HabitValidationError(validation.errors);
    }

    const habits = this.readHabits();
    const title = input.title.trim();

    if (existingId === undefined) {
      const session = await this.requireSession();
      const habit: Habit = {
        id: newId(),
        userId: session.userId,
        title,
        icon: input.icon,
        xpReward: input.xpReward,
        startDate: input.startDate,
        repeat: input.repeat,
        reminderTime: input.reminderTime,
        isArchived: false,
        archivedOn: null,
        createdAt: new Date().toISOString(),
      };
      habits.push(habit);
      writeJson(STORAGE_KEYS.habits, habits);
      this.emit({ type: 'habits' });
      return habit;
    }

    const index = habits.findIndex((h) => h.id === existingId);
    if (index === -1) {
      throw new Error(`Habit ${existingId} was not found.`);
    }
    const updated: Habit = {
      ...habits[index],
      title,
      icon: input.icon,
      xpReward: input.xpReward,
      startDate: input.startDate,
      repeat: input.repeat,
      reminderTime: input.reminderTime,
    };
    habits[index] = updated;
    writeJson(STORAGE_KEYS.habits, habits);
    this.emit({ type: 'habits' });
    return updated;
  }

  async archiveHabit(habitId: string, archiveOn: IsoDate): Promise<void> {
    const habits = this.readHabits();
    const index = habits.findIndex((h) => h.id === habitId);
    if (index === -1) {
      throw new Error(`Habit ${habitId} was not found.`);
    }
    habits[index] = { ...habits[index], isArchived: true, archivedOn: archiveOn };
    writeJson(STORAGE_KEYS.habits, habits);
    this.emit({ type: 'habits' });
  }

  async listRecords(from: IsoDate, to: IsoDate): Promise<DailyRecord[]> {
    return this.readRecords().filter((r) => r.date >= from && r.date <= to);
  }

  async setCompletion(
    habitId: string,
    date: IsoDate,
    completed: boolean,
    now: Date,
  ): Promise<DailyRecord> {
    const habit = this.readHabits().find((h) => h.id === habitId);
    if (!habit) {
      throw new Error(`Habit ${habitId} was not found.`);
    }
    if (!isScheduled(habit, date)) {
      throw new Error(`Habit "${habit.title}" is not scheduled on ${date}.`);
    }
    const today = toIsoDate(now);
    if (date > today) {
      throw new Error('Future quests cannot be completed yet.');
    }
    if (isDayClosed(date, today)) {
      throw new Error('This day is closed. Records older than 7 days cannot change.');
    }

    const records = this.readRecords();
    const index = records.findIndex((r) => r.habitId === habitId && r.date === date);
    const existing = index === -1 ? undefined : records[index];

    const record: DailyRecord = completed
      ? {
          id: existing?.id ?? newId(),
          userId: habit.userId,
          date,
          habitId,
          status: 'COMPLETED',
          completedAt: existing?.status === 'COMPLETED' && existing.completedAt
            ? existing.completedAt
            : now.toISOString(),
          habitTitleSnapshot: existing?.habitTitleSnapshot ?? habit.title,
          xpAwarded: habit.xpReward,
        }
      : {
          id: existing?.id ?? newId(),
          userId: habit.userId,
          date,
          habitId,
          status: 'SCHEDULED_PENDING',
          completedAt: null,
          habitTitleSnapshot: existing?.habitTitleSnapshot ?? habit.title,
          xpAwarded: 0,
        };

    if (index === -1) {
      records.push(record);
    } else {
      records[index] = record;
    }
    writeJson(STORAGE_KEYS.records, records);

    // Keep the stored total and level in step with the records, as the Cloud trigger does.
    const profile = await this.getProfile();
    const newTotal = totalXp(records);
    const updatedProfile: UserProfile = {
      ...profile,
      totalXp: newTotal,
      level: levelFromTotalXp(newTotal).level,
    };
    writeJson(STORAGE_KEYS.profile, updatedProfile);

    this.emit({ type: 'records', from: date, to: date });
    this.emit({ type: 'profile' });
    return record;
  }

  /** Stub for now. Returns without changing any record. Snapshot logic arrives with task 2.20. */
  async freezePastDays(_today: IsoDate): Promise<void> {
    return;
  }

  async getProfile(): Promise<UserProfile> {
    const stored = readJson<UserProfile | null>(STORAGE_KEYS.profile, null);
    if (stored !== null) return stored;

    const session = await this.requireSession();
    return {
      userId: session.userId,
      playerName: 'Player',
      totalXp: 0,
      level: 1,
      currentStreak: 0,
      longestStreak: 0,
      morningReminderTime: '08:00',
      eveningStreakAlertTime: '20:30',
      notificationsEnabled: false,
      timezone: detectTimezone(),
      unlockedAchievements: [],
    };
  }

  async updateReminderSettings(patch: ReminderSettingsPatch): Promise<UserProfile> {
    const current = await this.getProfile();
    const updated: UserProfile = { ...current, ...patch };
    writeJson(STORAGE_KEYS.profile, updated);
    this.emit({ type: 'profile' });
    return updated;
  }

  async updateProgress(patch: ProgressPatch): Promise<UserProfile> {
    const current = await this.getProfile();
    const updated: UserProfile = { ...current, ...patch };
    const changed = (Object.keys(patch) as (keyof ProgressPatch)[]).some(
      (k) => JSON.stringify(current[k]) !== JSON.stringify(updated[k]),
    );
    if (!changed) return current;
    writeJson(STORAGE_KEYS.profile, updated);
    this.emit({ type: 'profile' });
    return updated;
  }

  /** Deletes every quest, record, and progress value kept on this device. */
  async resetDemo(): Promise<void> {
    for (const key of Object.values(STORAGE_KEYS)) localStorage.removeItem(key);
    this.emit({ type: 'session' });
  }

  async savePushSubscription(label: string, subscription: PushSubscriptionJSON): Promise<void> {
    const subscriptions = this.readPushSubscriptions();
    subscriptions.push({
      id: newId(),
      deviceLabel: label,
      subscription,
      createdAt: new Date().toISOString(),
    });
    writeJson(STORAGE_KEYS.pushSubscriptions, subscriptions);
  }

  async removePushSubscription(id: string): Promise<void> {
    const subscriptions = this.readPushSubscriptions();
    writeJson(
      STORAGE_KEYS.pushSubscriptions,
      subscriptions.filter((s) => s.id !== id),
    );
  }

  subscribe(listener: (event: RepoEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: RepoEvent): void {
    for (const listener of [...this.listeners]) {
      listener(event);
    }
  }

  private readHabits(): Habit[] {
    return readJson<Habit[]>(STORAGE_KEYS.habits, []);
  }

  private readRecords(): DailyRecord[] {
    return readJson<DailyRecord[]>(STORAGE_KEYS.records, []);
  }

  private readPushSubscriptions(): LocalPushSubscription[] {
    return readJson<LocalPushSubscription[]>(STORAGE_KEYS.pushSubscriptions, []);
  }

  private async requireSession(): Promise<AppSession> {
    const session = await this.getSession();
    if (session === null) {
      throw new Error('No active session. Start Demo Mode first.');
    }
    return session;
  }
}
