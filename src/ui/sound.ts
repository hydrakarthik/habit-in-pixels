/**
 * 8-bit sound effects synthesized with the Web Audio API. No audio files are loaded.
 * The audio context is created lazily on the first user gesture, as browsers require.
 */
export type Sfx =
  | 'click'
  | 'coin'
  | 'undo'
  | 'success'
  | 'error'
  | 'levelup'
  | 'fanfare'
  | 'open'
  /** Quest reminder: bright bell chime. */
  | 'reminder'
  /** Morning briefing: rising wake-up fanfare. */
  | 'morning'
  /** Evening streak alert: urgent two-tone alarm. */
  | 'alarm';

export const SOUND_KEY = 'lifequest:sound';

let ctx: AudioContext | null = null;
let muted = readMuted();
const listeners = new Set<(muted: boolean) => void>();

function readMuted(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === 'off';
  } catch {
    return false;
  }
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(next: boolean): void {
  muted = next;
  try {
    localStorage.setItem(SOUND_KEY, next ? 'off' : 'on');
  } catch {
    /* storage unavailable */
  }
  for (const l of listeners) l(next);
}

export function onMutedChange(listener: (muted: boolean) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** One square-wave note. `at` is seconds from now. */
function note(ac: AudioContext, freq: number, at: number, dur: number, vol = 0.08, type: OscillatorType = 'square') {
  const t = ac.currentTime + at;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

type Note = [freq: number, at: number, dur: number, vol?: number, wave?: OscillatorType];

const PATTERNS: Record<Sfx, Note[]> = {
  reminder: [
    [1047, 0, 0.14, 0.14, 'triangle'], [1319, 0.14, 0.14, 0.14, 'triangle'], [1568, 0.28, 0.3, 0.14, 'triangle'],
    [1568, 0.72, 0.1, 0.12, 'triangle'], [2093, 0.82, 0.5, 0.12, 'triangle'],
  ],
  morning: [
    [523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1047, 0.36, 0.3],
    [784, 0.7, 0.1], [1047, 0.8, 0.1], [1319, 0.9, 0.5],
  ],
  alarm: [
    [880, 0, 0.14, 0.09], [660, 0.17, 0.14, 0.09], [880, 0.34, 0.14, 0.09], [660, 0.51, 0.14, 0.09],
    [880, 0.68, 0.14, 0.09], [988, 0.88, 0.45, 0.09],
  ],
  click: [[660, 0, 0.04, 0.05]],
  open: [[523, 0, 0.05, 0.05], [784, 0.05, 0.07, 0.05]],
  coin: [[988, 0, 0.07], [1319, 0.07, 0.22]],
  undo: [[523, 0, 0.07, 0.06], [392, 0.07, 0.12, 0.06]],
  success: [[659, 0, 0.08, 0.06], [880, 0.08, 0.14, 0.06]],
  error: [[196, 0, 0.12, 0.08], [147, 0.12, 0.2, 0.08]],
  levelup: [
    [523, 0, 0.1], [659, 0.1, 0.1], [784, 0.2, 0.1], [1047, 0.3, 0.1], [784, 0.4, 0.08], [1047, 0.48, 0.35],
  ],
  fanfare: [
    [784, 0, 0.12], [784, 0.14, 0.08], [784, 0.24, 0.08], [1047, 0.34, 0.45],
  ],
};

/** Haptic patterns for Android. iOS Safari ignores navigator.vibrate. */
const VIBRATION: Partial<Record<Sfx, number | number[]>> = {
  coin: 35,
  error: [60, 40, 60],
  levelup: [40, 30, 40, 30, 120],
  fanfare: [80, 40, 160],
  reminder: [100, 60, 100],
  morning: [60, 40, 60, 40, 200],
  alarm: [200, 100, 200, 100, 300],
};

export function playSfx(sfx: Sfx): void {
  if (muted) return;
  const buzz = VIBRATION[sfx];
  if (buzz !== undefined && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(buzz);
    } catch {
      /* vibration blocked */
    }
  }
  const ac = audio();
  if (!ac) return;
  for (const [freq, at, dur, vol, wave] of PATTERNS[sfx]) note(ac, freq, at, dur, vol, wave);
}

/**
 * Plays a click for every enabled button press. Buttons with data-sfx="none" are skipped
 * because they play their own sound.
 */
export function installClickSounds(): void {
  document.addEventListener(
    'click',
    (e) => {
      const btn = (e.target as Element | null)?.closest?.('button');
      if (!btn || btn.disabled || btn.dataset.sfx === 'none') return;
      playSfx('click');
    },
    true,
  );
}
