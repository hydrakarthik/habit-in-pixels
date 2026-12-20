import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cloudFriends, cloudRepository, hasCloudConfig, localCommunity, localRepository } from './data/repository';
import type { QuestRepository } from './data/QuestRepository';
import { periodStart, statsForRange } from './domain/analytics';
import { useAvatar } from './ui/Avatar';
import { CloudFriendsView } from './ui/CloudFriendsView';
import { useFriends } from './ui/useFriends';
import { LeaderboardView } from './ui/LeaderboardView';
import { NotificationBannerHost } from './ui/NotificationBanner';
import { NotificationCenter, useInbox } from './ui/NotificationCenter';
import { useReminderScheduler } from './ui/useReminderScheduler';
import { inbox } from './reminders/inbox';
import { SENT_KEY } from './reminders/localSchedule';
import { summarizeDay } from './domain/streaks';
import { TROPHIES } from './domain/trophies';
import { PlayerHud } from './ui/Avatar';
import type { Habit } from './domain/types';
import { AnalyticsView } from './ui/AnalyticsView';
import { AppShell, type AppTab, type ShellLayout } from './ui/AppShell';
import { AuthScreen } from './ui/AuthScreen';
import { CalendarView, Heatmap } from './ui/CalendarView';
import { errorText, IconButton, PixelButton, SoundToggle, toast, ToastHost } from './ui/common';
import { HabitEditorModal } from './ui/HabitEditorModal';
import { JourneyView, TrophiesView } from './ui/JourneyView';
import { PlayerCard, SyncBadge } from './ui/PlayerCard';
import { ReminderSettingsModal } from './ui/ReminderSettingsModal';
import { playSfx } from './ui/sound';
import { ThemeToggle } from './ui/theme';
import { TodayQuests } from './ui/TodayQuests';
import { useQuestStore } from './ui/useQuestStore';

const LAYOUT_KEY = 'lifequest:layout';

/**
 * True while a Supabase account is signed in, undefined while that is still being checked.
 * A signed-in account replaces any Demo Mode session, so Exit returns to the sign-in screen.
 */
function useCloudSignedIn(): boolean | undefined {
  const [signedIn, setSignedIn] = useState<boolean | undefined>(cloudRepository ? undefined : false);
  useEffect(() => {
    if (!cloudRepository) return;
    const cloud = cloudRepository;
    const check = () =>
      void cloud.getSession().then(async (s) => {
        if (s !== null) await localRepository.signOut();
        setSignedIn(s !== null);
      });
    check();
    return cloud.subscribe((e) => {
      if (e.type === 'session') check();
    });
  }, []);
  return signedIn;
}

/** Reads ?view=today (used by notification clicks) and maps it to a tab. */
function tabFromUrl(): AppTab | null {
  const view = new URLSearchParams(window.location.search).get('view');
  return view === 'today' ? 'quests' : null;
}

/** Phone layout is the default. The wide desktop layout is opt-in. */
function readLayout(): ShellLayout {
  return localStorage.getItem(LAYOUT_KEY) === 'responsive' ? 'responsive' : 'mobile';
}

function useIsWideViewport(): boolean {
  const query = '(min-width: 768px)';
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}

export default function App() {
  const cloudSignedIn = useCloudSignedIn();
  // Signed-in accounts keep their quests in Supabase. Demo Mode keeps them on this device.
  const repo: QuestRepository = cloudSignedIn && cloudRepository ? cloudRepository : localRepository;
  const store = useQuestStore(repo);
  const { session, profile, today, derived, actions } = store;

  const [layout, setLayout] = useState<ShellLayout>(readLayout);
  const wideViewport = useIsWideViewport();
  /** True when the desktop layout is actually on screen. */
  const desktop = layout === 'responsive' && wideViewport;

  const [tab, setTab] = useState<AppTab>(() => tabFromUrl() ?? 'quests');
  const [date, setDate] = useState(today);
  const [editor, setEditor] = useState<{ habit: Habit | null } | null>(null);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const { unread } = useInbox();
  useReminderScheduler(store);

  // Stats shown on the friends leaderboard, computed from local quests.
  const [skin] = useAvatar();
  const weeklyXp = useMemo(
    () => statsForRange(store.habits, store.records, periodStart('WEEK', today, derived.start), today, today).xpEarned,
    [store.habits, store.records, today, derived.start],
  );
  const myStats = { level: derived.level.level, streak: derived.streaks.current, weeklyXp };
  const friends = useFriends(
    session ? cloudFriends : null,
    { name: profile?.playerName ?? 'Player', avatarId: skin.id },
    myStats,
  );

  useEffect(() => localStorage.setItem(LAYOUT_KEY, layout), [layout]);

  // Dashboard and Trophies have no tab in the phone layout.
  useEffect(() => {
    if (!desktop && tab === 'dashboard') setTab('quests');
    if (!desktop && tab === 'trophies') setTab('journey');
  }, [desktop, tab]);

  // Notification clicks while the app is open.
  useEffect(() => {
    const onPop = () => {
      if (tabFromUrl() === 'quests') {
        setTab('quests');
        setDate(today);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [today]);

  // Keep the selected date on today when the day rolls over.
  useEffect(() => setDate((d) => (d > today ? today : d)), [today]);

  // Level-up and trophy fanfares. The first load only records the baseline.
  const prev = useRef<{ level: number; trophies: number } | null>(null);
  useEffect(() => {
    if (!profile) {
      prev.current = null;
      return;
    }
    const now = { level: derived.level.level, trophies: profile.unlockedAchievements.length };
    const before = prev.current;
    prev.current = now;
    if (!before) return;
    if (now.level > before.level) {
      playSfx('levelup');
      toast(`LEVEL UP! You reached Level ${now.level}!`);
    } else if (now.trophies > before.trophies) {
      const newest = TROPHIES.find((t) => t.id === profile.unlockedAchievements[now.trophies - 1]);
      playSfx('fanfare');
      toast(`Trophy unlocked: ${newest?.name ?? 'New trophy'}!`);
    }
  }, [profile, derived.level.level]);

  const openDay = useCallback((d: string) => {
    setDate(d);
    setTab('quests');
  }, []);

  if (cloudSignedIn === undefined || session === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page font-pixel text-sm text-ink">
        Loading…
      </div>
    );
  }

  if (session === null) {
    // After sign-in, useCloudSignedIn switches to the account's own quests in Supabase.
    // New accounts and new players without an account both start empty.
    const startWithAccount = async (fn: () => Promise<void>) => {
      await fn();
      playSfx('levelup');
    };
    return (
      <>
        <AuthScreen
          cloudAvailable={hasCloudConfig() && cloudFriends !== null}
          onDemo={async () => {
            playSfx('levelup');
            await localRepository.startDemo();
          }}
          onSignIn={(email, password) => startWithAccount(() => cloudFriends!.signIn(email, password))}
          onSignUp={(email, password) =>
            startWithAccount(async () => {
              const { needsConfirmation } = await cloudFriends!.signUp(email, password);
              if (needsConfirmation) {
                throw new Error('Account created! Open the confirmation link in your email, then sign in.');
              }
            })
          }
        />
        <ToastHost />
      </>
    );
  }

  if (!profile) return null;

  async function exit() {
    try {
      await actions.signOut();
      // Notification history is kept on this device. The next player must not see it.
      inbox.clear();
      localStorage.removeItem(SENT_KEY);
    } catch (e) {
      toast(errorText(e), 'error');
    }
  }

  async function resetDemo() {
    if (window.confirm('Delete all quests and progress on this device?')) {
      await localRepository.resetDemo();
      await localRepository.startDemo();
      toast('Data reset.');
    }
  }

  const quests = (
    <TodayQuests
      store={store}
      date={date}
      onDateChange={setDate}
      onAdd={() => setEditor({ habit: null })}
      onEdit={(habit) => setEditor({ habit })}
    />
  );

  let main;
  switch (tab) {
    case 'dashboard':
      main = (
        <div className="flex flex-col gap-6">
          {quests}
          <Heatmap store={store} onPick={openDay} />
          <AnalyticsView store={store} />
        </div>
      );
      break;
    case 'quests':
      main = quests;
      break;
    case 'calendar':
      main = <CalendarView store={store} onOpenDay={openDay} />;
      break;
    case 'stats':
      main = <AnalyticsView store={store} />;
      break;
    case 'journey':
      main = (
        <div className="flex flex-col gap-6">
          <JourneyView store={store} />
          {/* The phone layout has no Trophies tab, so trophies live under Journey there. */}
          {desktop ? null : <TrophiesView store={store} />}
          {desktop ? null : (
            <div className="flex flex-wrap gap-2">
              <PixelButton onClick={() => setRemindersOpen(true)}>Reminder Settings</PixelButton>
              {session.mode === 'demo' ? <PixelButton onClick={resetDemo}>Reset Data</PixelButton> : null}
              <PixelButton onClick={exit}>Exit</PixelButton>
            </div>
          )}
        </div>
      );
      break;
    case 'trophies':
      main = <TrophiesView store={store} />;
      break;
    case 'friends':
      main = cloudFriends ? (
        <CloudFriendsView service={cloudFriends} friends={friends} myStats={myStats} />
      ) : (
        <LeaderboardView store={store} community={localCommunity} />
      );
      break;
  }

  const bell = (
    <div className="relative">
      <IconButton
        icon="bell"
        label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        onClick={() => setInboxOpen(true)}
      />
      {unread > 0 ? (
        <span className="pointer-events-none absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center border-2 border-frame bg-[#e03131] px-0.5 font-pixel text-[9px] text-white">
          {unread > 9 ? '9+' : unread}
        </span>
      ) : null}
    </div>
  );

  const account = (
    <div className="flex items-center gap-2">
      <span className="text-sm opacity-80">{session.mode === 'demo' ? 'Demo player' : session.email}</span>
      <PixelButton className="!px-2 !py-1.5" onClick={exit}>
        Exit
      </PixelButton>
    </div>
  );

  // The layout switch only makes sense on screens wide enough for the desktop layout.
  const layoutSwitch = wideViewport ? (
    <IconButton
      icon={layout === 'mobile' ? 'monitor' : 'phone'}
      label={layout === 'mobile' ? 'Switch to wide desktop view' : 'Switch to phone view'}
      onClick={() => setLayout(layout === 'mobile' ? 'responsive' : 'mobile')}
    />
  ) : null;

  const todaySummary = summarizeDay(store.habits, store.index, today, today);
  const hud = (
    <PlayerHud
      name={profile.playerName}
      level={derived.level}
      todayDone={todaySummary.completed}
      todayTotal={todaySummary.scheduled}
      streak={derived.streaks.current}
    />
  );

  // The phone layout shows the HUD instead of the sidebar player card.
  const sidebar = !desktop ? null : (
    <div className="flex flex-col gap-4">
      <PlayerCard
        profile={profile}
        level={derived.level}
        totalXp={derived.xp}
        currentStreak={derived.streaks.current}
        longestStreak={Math.max(derived.streaks.longest, profile.longestStreak)}
      />
      {desktop ? (
        <div className="flex flex-col gap-2">
          <PixelButton tone="primary" onClick={() => setEditor({ habit: null })}>
            + Add New Quest
          </PixelButton>
          <PixelButton onClick={() => setRemindersOpen(true)}>Reminder Settings</PixelButton>
          {session.mode === 'demo' ? <PixelButton onClick={resetDemo}>Reset Data</PixelButton> : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      <AppShell
        layout={layout}
        activeTab={tab}
        onTabChange={(t) => {
          setTab(t);
          if (t === 'quests') setDate(today);
        }}
        sidebar={sidebar}
        hud={hud}
        badges={{ friends: friends.incomingCount }}
        bell={bell}
        themeToggle={<ThemeToggle />}
        syncBadge={<SyncBadge state={session.mode === 'demo' ? 'DEMO' : 'LIVE'} />}
        account={account}
        extraControls={
          <>
            {layoutSwitch}
            <SoundToggle />
          </>
        }
      >
        {main}
      </AppShell>

      {editor ? (
        <HabitEditorModal
          habit={editor.habit}
          today={today}
          onSave={actions.saveHabit}
          onArchive={actions.archiveHabit}
          onClose={() => setEditor(null)}
        />
      ) : null}

      {inboxOpen ? (
        <NotificationCenter
          onClose={() => setInboxOpen(false)}
          onOpenSettings={() => {
            setInboxOpen(false);
            setRemindersOpen(true);
          }}
        />
      ) : null}

      <NotificationBannerHost
        onOpen={() => {
          setTab('quests');
          setDate(today);
        }}
      />

      {remindersOpen ? (
        <ReminderSettingsModal
          profile={profile}
          onSave={actions.updateReminderSettings}
          onSavePush={(label, sub) => repo.savePushSubscription(label, sub)}
          onClose={() => setRemindersOpen(false)}
        />
      ) : null}

      <ToastHost />
    </>
  );
}
