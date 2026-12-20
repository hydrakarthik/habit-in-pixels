import { useEffect, useState } from 'react';
import { inbox, type InboxItem, type InboxKind } from '../reminders/inbox';
import { showSystemNotification } from '../pwa/notifications';
import { PixelIcon } from './pixel/PixelIcon';
import { playSfx, type Sfx } from './sound';

/** Sound for each kind of reminder, so each one is recognizable without looking. */
export const KIND_SOUND: Record<InboxKind, Sfx> = {
  MORNING: 'morning',
  EVENING: 'alarm',
  HABIT: 'reminder',
  TEST: 'reminder',
  FRIEND: 'fanfare',
};

const KIND_HEADER: Record<InboxKind, { label: string; color: string }> = {
  MORNING: { label: 'Morning Briefing', color: '#ffd43b' },
  EVENING: { label: 'Streak Alert!', color: '#ff6b6b' },
  HABIT: { label: 'Quest Reminder', color: '#69db7c' },
  TEST: { label: 'Test Notification', color: '#74c0fc' },
  FRIEND: { label: 'Friends', color: '#da77f2' },
};

const bannerListeners = new Set<(item: InboxItem) => void>();

/**
 * Delivers one notification: saves it to the inbox, slides in the in-app banner, plays the
 * kind's sound and vibration, and also shows a phone notification when the browser allows it.
 */
export async function deliverNotification(
  msg: Pick<InboxItem, 'kind' | 'title' | 'body' | 'icon'>,
): Promise<{ system: boolean }> {
  const item = inbox.add(msg);
  playSfx(KIND_SOUND[msg.kind]);
  for (const l of bannerListeners) l(item);
  const system = document.visibilityState === 'hidden' || msg.kind === 'TEST'
    ? await showSystemNotification(msg.title, msg.body, `${msg.kind}-${item.id}`)
    : false;
  return { system };
}

/** Survival-game style toast that slides down from the top. Tapping it opens today's quests. */
export function NotificationBannerHost({ onOpen }: { onOpen: () => void }) {
  const [items, setItems] = useState<InboxItem[]>([]);

  useEffect(() => {
    const add = (item: InboxItem) => {
      setItems((prev) => [item, ...prev].slice(0, 3));
      window.setTimeout(() => setItems((prev) => prev.filter((p) => p.id !== item.id)), 7000);
    };
    bannerListeners.add(add);
    return () => {
      bannerListeners.delete(add);
    };
  }, []);

  if (items.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-2 z-[70] flex flex-col items-center gap-2 px-3">
      {items.map((item) => {
        const head = KIND_HEADER[item.kind];
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setItems((prev) => prev.filter((p) => p.id !== item.id));
              onOpen();
            }}
            className="banner-in pointer-events-auto flex w-full max-w-[440px] items-center gap-3 border-4 border-[#1b1b1b] bg-[#2b2622] p-2.5 text-left text-[#f1f3f5] shadow-[0_4px_0_0_#000,inset_0_0_0_2px_#5c4a3a]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-[#5c4a3a] bg-[#1b1714]">
              <PixelIcon icon={item.icon} size={28} className="text-[#f1f3f5]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-pixel text-[10px] leading-tight" style={{ color: head.color }}>
                {head.label}
              </span>
              <span className="mt-1 block truncate font-semibold leading-tight">{item.title}</span>
              <span className="block truncate text-sm opacity-80">{item.body}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
