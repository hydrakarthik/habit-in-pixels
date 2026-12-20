import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { PixelIcon } from './pixel/PixelIcon';
import { isMuted, onMutedChange, playSfx, setMuted } from './sound';

type Tone = 'primary' | 'plain' | 'danger';

const TONES: Record<Tone, string> = {
  primary: 'bg-progress text-card',
  plain: 'bg-card text-ink',
  danger: 'bg-[#b23a2b] text-[#fbf7ec]',
};

export function PixelButton({
  tone = 'plain',
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  return (
    <button
      type="button"
      {...rest}
      className={`border-4 border-frame px-3 py-2 font-pixel text-[13px] leading-none shadow-[3px_3px_0_0_var(--color-frame)] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 ${TONES[tone]} ${className}`}
    />
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="font-pixel text-xs leading-relaxed text-ink">{children}</h2>
      {right}
    </div>
  );
}

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    playSfx('open');
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full overflow-y-auto border-[6px] border-frame bg-card p-4 shadow-[6px_6px_0_0_var(--color-frame)] sm:max-w-lg"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-pixel text-xs text-ink">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="border-2 border-frame px-2 font-pixel text-[13px]"
          >
            X
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'error';
}

let toastSeq = 0;
const toastListeners = new Set<(t: ToastMessage) => void>();

/** Shows a short message at the bottom of the screen. */
export function toast(text: string, tone: ToastMessage['tone'] = 'info'): void {
  const msg = { id: ++toastSeq, text, tone };
  if (tone === 'error') playSfx('error');
  for (const l of toastListeners) l(msg);
}

/** Square pixel icon button used in the header. */
export function IconButton({
  icon,
  label,
  onClick,
  className = '',
  badge,
}: {
  icon: string;
  label: string;
  onClick: () => void;
  className?: string;
  badge?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`relative flex h-9 w-9 shrink-0 items-center justify-center border-4 border-frame bg-page text-ink active:translate-y-[2px] ${className}`}
    >
      <PixelIcon icon={icon} size={18} />
      {badge ? <span className="absolute -right-1.5 -top-1.5 h-3 w-3 border-2 border-frame bg-progress" /> : null}
    </button>
  );
}

/** Mutes or unmutes sound effects, persisted in LocalStorage. */
export function SoundToggle() {
  const [muted, setLocal] = useState(isMuted);
  useEffect(() => onMutedChange(setLocal), []);
  return (
    <IconButton
      icon={muted ? 'mute' : 'sound'}
      label={muted ? 'Turn sound on' : 'Turn sound off'}
      onClick={() => {
        setMuted(!muted);
        if (muted) playSfx('success');
      }}
    />
  );
}

export function ToastHost() {
  const [items, setItems] = useState<ToastMessage[]>([]);
  useEffect(() => {
    const add = (t: ToastMessage) => {
      setItems((prev) => [...prev, t]);
      window.setTimeout(() => setItems((prev) => prev.filter((p) => p.id !== t.id)), 3500);
    };
    toastListeners.add(add);
    return () => {
      toastListeners.delete(add);
    };
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-28 z-[60] flex flex-col items-center gap-2 px-4">
      {items.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`border-4 border-frame px-4 py-2 text-sm shadow-[3px_3px_0_0_var(--color-frame)] ${
            t.tone === 'error' ? 'bg-[#b23a2b] text-[#fbf7ec]' : 'bg-card text-ink'
          }`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
