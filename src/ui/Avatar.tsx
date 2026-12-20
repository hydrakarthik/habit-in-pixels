import { useEffect, useState } from 'react';
import type { LevelInfo } from '../domain/types';
import { Modal } from './common';
import { PixelSprite } from './pixel/PixelSprite';
import { playSfx } from './sound';

/** Blocky 8x8 heads. Letters map to the skin's palette; `.` is transparent. */
export interface AvatarSkin {
  id: string;
  name: string;
  rows: readonly string[];
  palette: Readonly<Record<string, string>>;
}

export const AVATAR_SKINS: readonly AvatarSkin[] = [
  {
    id: 'adventurer',
    name: 'Adventurer',
    rows: ['HHHHHHHH', 'HHHHHHHH', 'HSSSSSSH', 'SSSSSSSS', 'SWESSEWS', 'SSSNNSSS', 'SSMMMMSS', 'SSSSSSSS'],
    palette: { H: '#4a2e1a', S: '#c98d5b', N: '#a86f43', W: '#ffffff', E: '#3b5bdb', M: '#6e3b22' },
  },
  {
    id: 'ranger',
    name: 'Ranger',
    rows: ['HHHHHHHH', 'HHHHHHHH', 'HHSSSSHH', 'HSSSSSSH', 'HWESSEWH', 'HSSNNSSH', 'HSSMMSSH', 'HSSSSSSH'],
    palette: { H: '#d9631e', S: '#f2c79e', N: '#d9a07a', W: '#ffffff', E: '#2f9e44', M: '#c0504d' },
  },
  {
    id: 'slime',
    name: 'Slime Knight',
    rows: ['GGGGGGGG', 'GLLGGGGG', 'GLGGGGGG', 'GDDGGDDG', 'GDDGGDDG', 'GGGGGGGG', 'GGDDDDGG', 'GGGGGGGG'],
    palette: { G: '#5fbf4a', L: '#9be08a', D: '#1f3d17' },
  },
  {
    id: 'mage',
    name: 'Night Mage',
    rows: ['PPPPPPPP', 'PPPPPPPP', 'PPKKKKPP', 'PKKKKKKP', 'PKYKKYKP', 'PKKKKKKP', 'PPKKKKPP', 'PPPPPPPP'],
    palette: { P: '#5b3b8c', K: '#1b1430', Y: '#ffd43b' },
  },
  {
    id: 'robot',
    name: 'Iron Bot',
    rows: ['RRRRRRRR', 'RLLLLLLR', 'RRRRRRRR', 'RCCRRCCR', 'RCCRRCCR', 'RRRRRRRR', 'RDRDRDRR', 'RRRRRRRR'],
    palette: { R: '#9aa3ad', L: '#cfd6dd', C: '#22d3ee', D: '#4b5563' },
  },
  {
    id: 'fox',
    name: 'Fox Scout',
    rows: ['O......O', 'OO....OO', 'OOOOOOOO', 'OOOOOOOO', 'OKOOOOKO', 'WWWOOWWW', 'WWWKKWWW', 'WWWWWWWW'],
    palette: { O: '#e8742c', W: '#f8f1e7', K: '#1f1a17' },
  },
];

export const AVATAR_KEY = 'lifequest:avatar';
const listeners = new Set<(id: string) => void>();

function readAvatar(): string {
  try {
    return localStorage.getItem(AVATAR_KEY) ?? AVATAR_SKINS[0].id;
  } catch {
    return AVATAR_SKINS[0].id;
  }
}

export function useAvatar(): [AvatarSkin, (id: string) => void] {
  const [id, setId] = useState(readAvatar);
  useEffect(() => {
    listeners.add(setId);
    return () => {
      listeners.delete(setId);
    };
  }, []);
  const set = (next: string) => {
    localStorage.setItem(AVATAR_KEY, next);
    for (const l of listeners) l(next);
  };
  return [AVATAR_SKINS.find((s) => s.id === id) ?? AVATAR_SKINS[0], set];
}

/** Avatar head in a beveled block frame. */
export function AvatarHead({ skin, size = 48 }: { skin: AvatarSkin; size?: number }) {
  return (
    <span
      className="inline-flex border-4 border-frame bg-page p-0.5 shadow-[inset_-3px_-3px_0_0_rgba(0,0,0,0.25),inset_3px_3px_0_0_rgba(255,255,255,0.35)]"
    >
      <PixelSprite rows={skin.rows} palette={skin.palette} size={size} label={`${skin.name} avatar`} />
    </span>
  );
}

const HEART = ['.KK.KK.', 'KRRKRWK', 'KRRRRRK', 'KRRRRRK', '.KRRRK.', '..KRK..', '...K...'];
const HEART_FULL = { K: '#2a0b0b', R: '#e03131', W: '#ffc9c9' };
const HEART_HALF_ROWS = ['.KK.KK.', 'KRRKEEK', 'KRRREEK', 'KRRREEK', '.KRREK.', '..KRK..', '...K...'];
const HEART_HALF = { K: '#2a0b0b', R: '#e03131', E: '#5c4a4a' };
const HEART_EMPTY = { K: '#2a0b0b', R: '#5c4a4a', W: '#5c4a4a' };

/** Ten hearts showing today's progress, in half-heart steps like a survival health bar. */
export function Hearts({ ratio }: { ratio: number }) {
  const halves = Math.round(Math.min(Math.max(ratio, 0), 1) * 20);
  return (
    <div className="flex gap-[2px]" role="img" aria-label={`Today's progress ${Math.round(ratio * 100)}%`}>
      {Array.from({ length: 10 }, (_, i) => {
        const filled = halves - i * 2;
        return filled >= 2 ? (
          <PixelSprite key={i} rows={HEART} palette={HEART_FULL} size={16} />
        ) : filled === 1 ? (
          <PixelSprite key={i} rows={HEART_HALF_ROWS} palette={HEART_HALF} size={16} />
        ) : (
          <PixelSprite key={i} rows={HEART} palette={HEART_EMPTY} size={16} />
        );
      })}
    </div>
  );
}

const FLAME = ['...O...', '..OO.O.', '.OOYOO.', 'OOYYYOO', 'OYYWYYO', 'OYWWWYO', '.OYYYO.'];
const FLAME_PAL = { O: '#e8590c', Y: '#fcc419', W: '#fff3bf' };

export interface PlayerHudProps {
  name: string;
  level: LevelInfo;
  todayDone: number;
  todayTotal: number;
  streak: number;
}

/** Survival-game style HUD: avatar head, name, hearts for today, streak flame, and a green XP bar. */
export function PlayerHud({ name, level, todayDone, todayTotal, streak }: PlayerHudProps) {
  const [skin, setSkin] = useAvatar();
  const [picking, setPicking] = useState(false);
  const pct = level.requiredForLevel > 0 ? (level.intoLevel / level.requiredForLevel) * 100 : 0;

  return (
    <div className="border-b-[6px] border-frame bg-card px-3 pb-2 pt-2.5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Change avatar"
          onClick={() => setPicking(true)}
          className="shrink-0 active:translate-y-[2px]"
        >
          <AvatarHead skin={skin} size={52} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate font-pixel text-[15px] text-ink">{name}</p>
            <span className="flex shrink-0 items-center gap-1 font-pixel text-[13px] text-ink" aria-label={`${streak}-day streak`}>
              <PixelSprite rows={FLAME} palette={FLAME_PAL} size={18} />
              {streak}
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <Hearts ratio={todayTotal === 0 ? 0 : todayDone / todayTotal} />
            <span className="shrink-0 text-sm opacity-80">
              {todayDone}/{todayTotal}
            </span>
          </div>
        </div>
      </div>

      {/* XP bar with the level number floating above its center. */}
      <div className="relative mt-3">
        <span className="mc-level absolute -top-[18px] left-1/2 -translate-x-1/2 font-pixel text-[15px]">
          {level.level}
        </span>
        <div
          role="progressbar"
          aria-label="Level progress"
          aria-valuemin={0}
          aria-valuemax={level.requiredForLevel}
          aria-valuenow={level.intoLevel}
          className="h-3.5 border-2 border-[#1b1b1b] bg-[#2b2b2b]"
        >
          <div className="mc-xp h-full" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1 text-right font-pixel text-[11px] text-ink opacity-80">
          {level.intoLevel.toLocaleString('en-US')} / {level.requiredForLevel.toLocaleString('en-US')} XP
        </p>
      </div>

      {picking ? (
        <Modal title="Choose Avatar" onClose={() => setPicking(false)}>
          <ul className="grid grid-cols-3 gap-3">
            {AVATAR_SKINS.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  data-sfx="none"
                  aria-pressed={s.id === skin.id}
                  onClick={() => {
                    setSkin(s.id);
                    playSfx('success');
                    setPicking(false);
                  }}
                  className={`flex w-full flex-col items-center gap-2 border-4 p-2 ${
                    s.id === skin.id ? 'border-progress bg-page' : 'border-frame bg-card'
                  }`}
                >
                  <AvatarHead skin={s} size={56} />
                  <span className="font-pixel text-[11px]">{s.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      ) : null}
    </div>
  );
}
