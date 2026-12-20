import { useState, type FormEvent } from 'react';
import { errorText, PixelButton } from './common';
import { PixelFrame } from './pixel/PixelFrame';
import { PixelIcon } from './pixel/PixelIcon';

interface Props {
  cloudAvailable: boolean;
  onDemo: () => Promise<void>;
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (email: string, password: string) => Promise<void>;
}

export function AuthScreen({ cloudAvailable, onDemo, onSignIn, onSignUp }: Props) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await (mode === 'signin' ? onSignIn : onSignUp)(email, password);
    } catch (err) {
      setError(errorText(err)); // email is kept
    } finally {
      setBusy(false);
    }
  }

  async function demo() {
    setBusy(true);
    try {
      await onDemo();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  const field = 'w-full border-4 border-frame bg-page px-2 py-2 text-sm text-ink disabled:opacity-50';

  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-4 text-ink">
      <PixelFrame variant="wood" className="w-full max-w-sm">
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <PixelIcon icon="star" size={48} className="text-[#d98e1f]" />
          <h1 className="font-pixel text-base leading-relaxed">HABIT IN PIXELS</h1>
          <p className="text-sm opacity-80">The Habit Tracking RPG</p>
        </div>

        {!cloudAvailable ? (
          <p role="note" className="my-3 border-2 border-dashed border-frame bg-page p-2 text-xs">
            Cloud sync is not configured (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY missing). Only Demo Mode is
            available.
          </p>
        ) : (
          <p className="my-3 text-xs opacity-80">
            An account lets friends find you and see your progress. Your quests are saved on this device.
          </p>
        )}

        <form onSubmit={submit} className="mt-3 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-1">
            {(['signin', 'signup'] as const).map((m) => (
              <button
                key={m}
                type="button"
                disabled={!cloudAvailable}
                onClick={() => setMode(m)}
                className={`border-2 border-frame py-1 font-pixel text-[12px] disabled:opacity-50 ${
                  mode === m ? 'bg-progress text-card' : 'bg-page'
                }`}
              >
                {m === 'signin' ? 'Sign In' : 'Sign Up'}
              </button>
            ))}
          </div>
          <input
            type="email"
            aria-label="Email"
            placeholder="Email"
            autoComplete="email"
            required
            disabled={!cloudAvailable}
            className={field}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            type="password"
            aria-label="Password"
            placeholder="Password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            required
            minLength={6}
            disabled={!cloudAvailable}
            className={field}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error ? (
            <p role="alert" className="text-sm text-[#b23a2b]">
              {error}
            </p>
          ) : null}
          <PixelButton tone="primary" type="submit" disabled={!cloudAvailable || busy}>
            {mode === 'signin' ? 'Sign In' : 'Create Account'}
          </PixelButton>
        </form>

        <div className="my-4 flex items-center gap-2 text-xs opacity-70">
          <span className="h-0.5 flex-1 bg-frame" /> or <span className="h-0.5 flex-1 bg-frame" />
        </div>
        <PixelButton className="w-full" onClick={demo} disabled={busy}>
          {cloudAvailable ? 'Play Without Account' : 'Try Demo Mode'}
        </PixelButton>
      </PixelFrame>
    </div>
  );
}
