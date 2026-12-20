import { useState, type FormEvent, type ReactNode } from 'react';
import { rankLeaderboard, type Friend, type LeaderboardSort, type SharedProgress } from '../data/community';
import type { Connection, FriendsService } from '../data/friends';
import { AVATAR_SKINS, AvatarHead } from './Avatar';
import { errorText, PixelButton, SectionTitle, toast } from './common';
import { PixelFrame } from './pixel/PixelFrame';
import { playSfx } from './sound';
import type { FriendsState } from './useFriends';

const SORTS: { id: LeaderboardSort; label: string }[] = [
  { id: 'weeklyXp', label: 'Week XP' },
  { id: 'streak', label: 'Streak' },
  { id: 'level', label: 'Level' },
];
const MEDALS = ['#f2b705', '#b8c2cc', '#c8743a'];

const skinFor = (id: string) => AVATAR_SKINS.find((s) => s.id === id) ?? AVATAR_SKINS[0];

interface Props {
  service: FriendsService;
  friends: FriendsState;
  /** The player's own stats, computed from local quests. */
  myStats: Omit<SharedProgress, 'name' | 'avatarId'>;
}

/** Runs an async action with a busy flag, a success sound, and an error toast. */
function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    try {
      await fn();
      if (done) {
        playSfx('success');
        toast(done);
      }
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}

export function CloudFriendsView({ service, friends, myStats }: Props) {
  if (friends.status === 'loading') {
    return <p className="py-10 text-center font-pixel text-[12px]">Loading friends…</p>;
  }
  if (friends.status === 'signed-out') return <FriendsAuthCard service={service} />;
  if (friends.status === 'error' || !friends.me) {
    return (
      <PixelFrame variant="wood">
        <SectionTitle>Friends</SectionTitle>
        <p className="text-sm">{friends.error ?? 'Something went wrong.'}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <PixelButton onClick={() => void friends.refresh()}>Retry</PixelButton>
          <PixelButton onClick={() => void service.signOut()}>Sign Out</PixelButton>
        </div>
      </PixelFrame>
    );
  }
  return <FriendsHome service={service} friends={friends} myStats={myStats} />;
}

function FriendsHome({ service, friends, myStats }: Props) {
  const me = friends.me!;
  const { busy, run } = useAction();
  const [sort, setSort] = useState<LeaderboardSort>('weeklyXp');
  const [code, setCode] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState(me.displayName);

  const incoming = friends.connections.filter((c) => c.relation === 'INCOMING');
  const outgoing = friends.connections.filter((c) => c.relation === 'OUTGOING');
  const all = friends.connections.filter((c) => c.relation === 'FRIEND');
  const sharingFriends: Friend[] = all
    .filter((c) => c.sharing)
    .map((c) => ({
      id: c.userId,
      code: c.friendCode,
      demo: false,
      name: c.displayName,
      avatarId: c.avatarId,
      level: c.level ?? 1,
      streak: c.streak ?? 0,
      weeklyXp: c.weeklyXp ?? 0,
    }));
  const privateFriends = all.filter((c) => !c.sharing);
  const rows = rankLeaderboard({ ...myStats, name: me.displayName, avatarId: me.avatarId }, me.sharing, sharingFriends, sort);
  const metric = (r: (typeof rows)[number]) =>
    sort === 'weeklyXp' ? `${r.weeklyXp.toLocaleString('en-US')} XP` : sort === 'streak' ? `${r.streak}d` : `LV ${r.level}`;

  const send = (e: FormEvent) => {
    e.preventDefault();
    void run('send', async () => {
      const result = await service.sendRequest(code);
      setCode('');
      const msg = {
        SENT: 'Friend request sent!',
        ACCEPTED: 'They had already asked you. You are now friends!',
        ALREADY_FRIENDS: 'You are already friends.',
        ALREADY_SENT: 'Request already sent. Waiting for them to accept.',
      }[result];
      playSfx(result === 'SENT' || result === 'ACCEPTED' ? 'success' : 'click');
      toast(msg);
      await friends.refresh();
    });
  };

  const removeFriend = (c: Connection) => {
    if (!window.confirm(`Remove ${c.displayName} from your friends?`)) return;
    void run(c.requestId, async () => {
      await service.remove(c.userId);
      await friends.refresh();
    }, 'Friend removed.');
  };

  async function share() {
    const text = `Add me on Habit in Pixels! My friend code is ${me.friendCode}`;
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(me.friendCode);
      toast('Friend code copied.');
    } catch {
      toast(`Your code: ${me.friendCode}`);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Your card */}
      <PixelFrame variant="wood">
        <div className="flex items-center gap-3">
          <AvatarHead skin={skinFor(me.avatarId)} size={44} />
          <div className="min-w-0 flex-1">
            {editingName ? (
              <form
                className="flex gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run('name', async () => {
                    await service.updateProfile({ displayName: name });
                    setEditingName(false);
                    await friends.refresh();
                  }, 'Name updated.');
                }}
              >
                <input
                  aria-label="Display name"
                  value={name}
                  maxLength={20}
                  onChange={(e) => setName(e.target.value)}
                  className="min-w-0 flex-1 border-2 border-frame bg-page px-2 py-1 text-sm text-ink"
                />
                <PixelButton type="submit" tone="primary" className="!px-2 !py-1" disabled={busy === 'name'}>
                  OK
                </PixelButton>
              </form>
            ) : (
              <button type="button" onClick={() => setEditingName(true)} className="block max-w-full truncate text-left">
                <span className="font-pixel text-[13px]">{me.displayName}</span>
                <span className="ml-1.5 text-xs opacity-60">edit</span>
              </button>
            )}
            <p className="mt-1 truncate text-xs opacity-70">{me.email}</p>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 border-2 border-frame bg-page px-3 py-2">
          <span className="min-w-0">
            <span className="block text-xs opacity-70">Your friend code</span>
            <span className="font-pixel text-[15px] tracking-wider">{me.friendCode}</span>
          </span>
          <PixelButton onClick={share} className="!px-2.5 !py-1.5 !text-[11px]">
            Share
          </PixelButton>
        </div>

        <label className="mt-3 flex items-center justify-between gap-3">
          <span className="min-w-0">
            <span className="block font-semibold">Share my progress</span>
            <span className="block text-sm opacity-80">Friends see your level, streak, and weekly XP. Quest names stay private.</span>
          </span>
          <input
            type="checkbox"
            className="h-6 w-6 shrink-0 accent-[var(--color-progress)]"
            checked={me.sharing}
            disabled={busy === 'sharing'}
            onChange={(e) => {
              const on = e.target.checked;
              void run('sharing', async () => {
                await service.updateProfile({ sharing: on });
                if (on) await service.publishStats(myStats);
                await friends.refresh();
              }, on ? 'Friends can now see your progress.' : 'Your progress is private.');
            }}
          />
        </label>
      </PixelFrame>

      {/* Requests */}
      {incoming.length > 0 || outgoing.length > 0 ? (
        <PixelFrame variant="wood">
          <SectionTitle>Requests</SectionTitle>
          <ul className="flex flex-col gap-2">
            {incoming.map((c) => (
              <PersonRow key={c.requestId} c={c} sub="wants to be friends">
                <PixelButton
                  tone="primary"
                  className="!px-2 !py-1.5 !text-[10px]"
                  disabled={busy === c.requestId}
                  onClick={() =>
                    void run(c.requestId, async () => {
                      await service.respond(c.requestId, true);
                      playSfx('fanfare');
                      await friends.refresh();
                    }, `You and ${c.displayName} are now friends!`)
                  }
                >
                  Accept
                </PixelButton>
                <PixelButton
                  className="!px-2 !py-1.5 !text-[10px]"
                  disabled={busy === c.requestId}
                  onClick={() =>
                    void run(c.requestId, async () => {
                      await service.respond(c.requestId, false);
                      await friends.refresh();
                    }, 'Request declined.')
                  }
                >
                  Decline
                </PixelButton>
              </PersonRow>
            ))}
            {outgoing.map((c) => (
              <PersonRow key={c.requestId} c={c} sub="waiting for them to accept">
                <PixelButton
                  className="!px-2 !py-1.5 !text-[10px]"
                  disabled={busy === c.requestId}
                  onClick={() =>
                    void run(c.requestId, async () => {
                      await service.remove(c.userId);
                      await friends.refresh();
                    }, 'Request cancelled.')
                  }
                >
                  Cancel
                </PixelButton>
              </PersonRow>
            ))}
          </ul>
        </PixelFrame>
      ) : null}

      {/* Add friend */}
      <PixelFrame variant="parchment">
        <SectionTitle>Add Friend</SectionTitle>
        <form onSubmit={send} className="flex gap-2">
          <input
            aria-label="Friend code"
            placeholder="HIP-7K2P"
            value={code}
            maxLength={8}
            autoCapitalize="characters"
            onChange={(e) => setCode(e.target.value)}
            className="min-w-0 flex-1 border-4 border-frame bg-card px-2 py-1.5 font-pixel text-[12px] uppercase text-ink"
          />
          <PixelButton tone="primary" type="submit" disabled={code.trim() === '' || busy === 'send'}>
            Send
          </PixelButton>
        </form>
        <p className="mt-2 text-xs opacity-70">Ask your friend for their code from their Friends tab.</p>
      </PixelFrame>

      {/* Leaderboard */}
      <PixelFrame variant="wood">
        <SectionTitle>Leaderboard</SectionTitle>
        <div role="tablist" aria-label="Rank by" className="mb-3 grid grid-cols-3 gap-1">
          {SORTS.map((s) => (
            <button
              key={s.id}
              role="tab"
              type="button"
              aria-selected={sort === s.id}
              onClick={() => setSort(s.id)}
              className={`border-2 border-frame py-1.5 font-pixel text-[10px] ${sort === s.id ? 'bg-progress text-card' : 'bg-page'}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <ol className="flex flex-col gap-2">
          {rows.map((r) => {
            const medal = r.rank <= 3 && rows.length > 1 ? MEDALS[r.rank - 1] : null;
            const friendConn = all.find((c) => c.userId === r.id);
            return (
              <li
                key={r.id}
                className={`flex items-center gap-2.5 border-4 p-2 ${r.isMe ? 'border-progress bg-card' : 'border-frame bg-page'}`}
              >
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-frame font-pixel text-[11px]"
                  style={medal ? { backgroundColor: medal, color: '#2c1e16' } : undefined}
                >
                  {r.rank}
                </span>
                <AvatarHead skin={skinFor(r.avatarId)} size={30} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold leading-tight">
                    {r.name}
                    {r.isMe ? <span className="ml-1 text-sm opacity-70">(you)</span> : null}
                  </p>
                  <p className="mt-1 whitespace-nowrap font-pixel text-[9px] leading-none opacity-80">
                    LV {r.level} · 🔥{r.streak}
                    {r.isMe && !r.visibleToFriends ? ' · private' : ''}
                  </p>
                </div>
                <span className="shrink-0 font-pixel text-[11px]">{metric(r)}</span>
                {friendConn ? (
                  <button
                    type="button"
                    data-sfx="none"
                    aria-label={`Cheer ${r.name}`}
                    title="Cheer"
                    onClick={() => {
                      playSfx('coin');
                      toast(`You cheered ${r.name}! 👏`);
                    }}
                    className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-frame bg-card text-sm"
                  >
                    👏
                  </button>
                ) : null}
              </li>
            );
          })}
        </ol>
        {all.length === 0 ? (
          <p className="mt-3 text-sm opacity-80">No friends yet. Share your code or add a friend&apos;s code above.</p>
        ) : null}
        {!me.sharing ? (
          <p className="mt-3 text-sm opacity-80">Your row is private. Turn on Share my progress to appear on friends&apos; boards.</p>
        ) : null}
      </PixelFrame>

      {/* All friends, including those who keep their progress private */}
      {all.length > 0 ? (
        <PixelFrame variant="parchment">
          <SectionTitle>Friends ({all.length})</SectionTitle>
          <ul className="flex flex-col gap-2">
            {[...all].sort((a, b) => a.displayName.localeCompare(b.displayName)).map((c) => (
              <PersonRow key={c.requestId} c={c} sub={c.sharing ? 'sharing progress' : 'progress is private'}>
                <PixelButton
                  className="!px-2 !py-1.5 !text-[10px]"
                  disabled={busy === c.requestId}
                  onClick={() => removeFriend(c)}
                >
                  Remove
                </PixelButton>
              </PersonRow>
            ))}
          </ul>
          {privateFriends.length > 0 ? (
            <p className="mt-2 text-xs opacity-70">Friends with private progress are not ranked.</p>
          ) : null}
        </PixelFrame>
      ) : null}

      <PixelButton
        onClick={() => {
          if (window.confirm('Sign out of your friends account? Your quests stay on this device.')) {
            void run('signout', () => service.signOut());
          }
        }}
      >
        Sign Out of Friends
      </PixelButton>
    </div>
  );
}

function PersonRow({ c, sub, children }: { c: Connection; sub: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5 border-2 border-frame bg-page p-2">
      <AvatarHead skin={skinFor(c.avatarId)} size={28} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold leading-tight">{c.displayName}</span>
        <span className="block truncate text-xs opacity-70">
          {c.friendCode} · {sub}
        </span>
      </span>
      <span className="flex shrink-0 gap-1.5">{children}</span>
    </li>
  );
}

function FriendsAuthCard({ service }: { service: FriendsService }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        await service.signIn(email, password);
        playSfx('success');
      } else {
        const { needsConfirmation } = await service.signUp(email, password);
        playSfx('success');
        if (needsConfirmation) {
          setInfo('Account created. Open the confirmation link in your email, then sign in here.');
          setMode('signin');
        }
      }
    } catch (err) {
      setError(errorText(err));
      playSfx('error');
    } finally {
      setBusy(false);
    }
  }

  const field = 'w-full border-4 border-frame bg-page px-2 py-2 text-sm text-ink';
  return (
    <PixelFrame variant="wood">
      <SectionTitle>Join the Guild</SectionTitle>
      <p className="mb-3 text-sm">
        Make a free account so friends can find you, send requests, and compare progress. Your quests stay on this
        device.
      </p>
      <div className="mb-3 grid grid-cols-2 gap-1">
        {(['signup', 'signin'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`border-2 border-frame py-1.5 font-pixel text-[11px] ${mode === m ? 'bg-progress text-card' : 'bg-page'}`}
          >
            {m === 'signup' ? 'Sign Up' : 'Sign In'}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="flex flex-col gap-2.5">
        <input
          type="email"
          aria-label="Email"
          placeholder="Email"
          autoComplete="email"
          required
          className={field}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          type="password"
          aria-label="Password"
          placeholder="Password (6+ characters)"
          autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
          required
          minLength={6}
          className={field}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error ? (
          <p role="alert" className="text-sm text-[#b23a2b]">
            {error}
          </p>
        ) : null}
        {info ? (
          <p role="status" className="text-sm text-progress">
            {info}
          </p>
        ) : null}
        <PixelButton tone="primary" type="submit" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'signup' ? 'Create Account' : 'Sign In'}
        </PixelButton>
      </form>
    </PixelFrame>
  );
}
