import type {
  DailyRecord,
  Habit,
  HabitInput,
  IsoDate,
  ReminderSettings,
  UserProfile,
} from '../domain/types';

/** Signed-in or demo session. `mode` tells the UI which adapter produced it. */
export interface AppSession {
  userId: string;
  email: string | null;
  mode: 'demo' | 'cloud';
}

/** Change notification. Listeners re-read the affected data when they receive one. */
export type RepoEvent =
  | { type: 'habits' }
  | { type: 'records'; from: IsoDate; to: IsoDate }
  | { type: 'profile' }
  | { type: 'session' };

/** Partial update for reminder settings. Omitted fields keep their stored value. */
export type ReminderSettingsPatch = Partial<ReminderSettings>;

/** Derived progress fields written back to the profile. */
export type ProgressPatch = Partial<
  Pick<UserProfile, 'currentStreak' | 'longestStreak' | 'unlockedAchievements' | 'playerName'>
>;

export interface QuestRepository {
  getSession(): Promise<AppSession | null>;
  signIn(email: string, password: string): Promise<AppSession>;
  signUp(email: string, password: string): Promise<AppSession>;
  signOut(): Promise<void>;

  listHabits(opts?: { includeArchived?: boolean }): Promise<Habit[]>;
  saveHabit(input: HabitInput, existingId?: string): Promise<Habit>;
  archiveHabit(habitId: string, archiveOn: IsoDate): Promise<void>;

  listRecords(from: IsoDate, to: IsoDate): Promise<DailyRecord[]>;
  setCompletion(habitId: string, date: IsoDate, completed: boolean, now: Date): Promise<DailyRecord>;
  freezePastDays(today: IsoDate): Promise<void>; // materializes MISSED and snapshots before today

  getProfile(): Promise<UserProfile>;
  updateReminderSettings(patch: ReminderSettingsPatch): Promise<UserProfile>;
  /** Stores derived streaks and unlocked trophies. Cloud Mode may also compute these server-side. */
  updateProgress(patch: ProgressPatch): Promise<UserProfile>;

  savePushSubscription(label: string, subscription: PushSubscriptionJSON): Promise<void>;
  removePushSubscription(id: string): Promise<void>;

  subscribe(listener: (event: RepoEvent) => void): () => void; // realtime or local change events
}
