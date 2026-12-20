import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  rankLeaderboard,
  type CommunityRepository,
  type CommunityState,
  type LeaderboardSort,
} from '../data/community';
import { periodStart, statsForRange } from '../domain/analytics';
import { AVATAR_SKINS, AvatarHead, useAvatar } from './Avatar';
import { errorText, PixelButton, SectionTitle, toast } from './common';
import { PixelFrame } from './pixel/PixelFrame';
import { playSfx } from './sound';
import type { QuestStore } from './useQuestStore';

const SORTS: { id: LeaderboardSort; label: string }[] = [
  { id: 'weeklyXp', label: 'Week XP' },
  { id: 'streak', label: 'Streak' },
  { id: 'level', label: 'Level' },
];

const MEDALS = ['#f2b705', '#b8c2cc', '#c8743a'];

function useCommunity(repo: CommunityRepository): CommunityState {
  const [state, setState] = useState(() => repo.getState());
  useEffect(() => repo.subscribe(() => setState(repo.getState())), [repo]);
  return state;
}

export function LeaderboardView({ store, community }: { store: QuestStore; community: CommunityRepository }) {
  const { habits, records, today, derived, profile } = store;
  const state = useCommunity(community);
  const [skin] = useAvatar();
  const [sort, setSort] = useState<LeaderboardSort>('weeklyXp');
  const [code, setCode] = useState('');

  const weeklyXp = useMemo(
    () => statsForRange(habits, records, periodStart('WEEK', today, derived.start), today, today).xpEarned,
    [habits, records, today, derived.start],
  );

  const me = {
    name: profile?.playerName ?? 'You',
    avatarId: skin.id,
    level: derived.level.level,
    streak: derived.streaks.current,
    weeklyXp,
  };
  const rows = rankLeaderboard(me, state.sharing, state.friends, sort);
  const metric = (r: (typeof rows)[number]) =>
    sort === 'weeklyXp' ? `${r.weeklyXp.toLocaleString('en-US')} XP` : sort === 'streak' ? `${r.streak}d` : `LV ${r.level}`;

  function add(e: FormEvent) {
    e.preventDefault();
    try {
      const f = community.addFriend(code);
      setCode('');
      playSfx('success');
      toast(`${f.name} joined your party!`);
    } catch (err) {
      toast(errorText(err), 'error');
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(state.myCode);
      toast('Friend code copied.');
    } catch {
      toast(`Your code: ${state.myCode}`);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Opt-in sharing */}
      <PixelFrame variant="wood">
        <SectionTitle>Share Progress</SectionTitle>
        <label className="flex items-center justify-between gap-3 border-2 border-frame bg-page p-3">
          <span className="min-w-0">
            <span className="block font-semibold">Show me to friends</span>
            <span className="block text-sm opacity-80">
              Shares only your name, avatar, level, streak, and weekly XP. Quest names stay private.
            </span>
          </span>
          <input
            type="checkbox"
            className="h-6 w-6 shrink-0 accent-[var(--color-progress)]"
            checked={state.sharing}
            onChange={(e) => {
              community.setSharing(e.target.checked);
              playSfx(e.target.checked ? 'success' : 'undo');
            }}
          />
        </label>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-sm">
            Your code: <span className="font-pixel text-[12px]">{state.myCode}</span>
          </span>
          <PixelButton onClick={copyCode} className="!px-2 !py-1.5 !text-[11px]">
            Copy
          </PixelButton>
        </div>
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
              className={`border-2 border-frame py-1.5 font-pixel text-[10px] ${
                sort === s.id ? 'bg-progress text-card' : 'bg-page'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <ol className="flex flex-col gap-2">
          {rows.map((r) => {
            const s = AVATAR_SKINS.find((x) => x.id === r.avatarId) ?? AVATAR_SKINS[0];
            const medal = r.rank <= 3 ? MEDALS[r.rank - 1] : null;
            return (
              <li
                key={r.id}
                className={`flex items-center gap-2.5 border-4 p-2 ${
                  r.isMe ? 'border-progress bg-card' : 'border-frame bg-page'
                }`}
              >
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-frame font-pixel text-[11px]"
                  style={medal ? { backgroundColor: medal, color: '#2c1e16' } : undefined}
                >
                  {r.rank}
                </span>
                <AvatarHead skin={s} size={30} />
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
                {!r.isMe ? (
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
        {!state.sharing ? (
          <p className="mt-3 text-sm opacity-80">Your row is private. Only you can see it until you turn on sharing.</p>
        ) : null}
      </PixelFrame>

      {/* Friends */}
      <PixelFrame variant="parchment">
        <SectionTitle>Add Friend</SectionTitle>
        <form onSubmit={add} className="flex gap-2">
          <input
            aria-label="Friend code"
            placeholder="HIP-7K2P"
            value={code}
            maxLength={8}
            onChange={(e) => setCode(e.target.value)}
            className="min-w-0 flex-1 border-4 border-frame bg-card px-2 py-1.5 font-pixel text-[12px] uppercase text-ink"
          />
          <PixelButton tone="primary" type="submit" disabled={code.trim() === ''}>
            Add
          </PixelButton>
        </form>
        {state.friends.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-1.5">
            {state.friends.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">
                  {f.name} <span className="font-pixel text-[10px] opacity-70">{f.code}</span>
                  {f.demo ? <span className="ml-1 opacity-60">(sample)</span> : null}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Remove ${f.name} from your friends?`)) community.removeFriend(f.id);
                  }}
                  className="shrink-0 border-2 border-frame px-2 py-0.5 font-pixel text-[10px]"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="mt-3 text-xs opacity-70">
          Demo Mode uses sample friends on this device. Real friends sync once Cloud Mode is connected.
        </p>
      </PixelFrame>
    </div>
  );
}
