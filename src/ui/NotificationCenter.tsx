import { useEffect, useState } from 'react';
import { inbox, type InboxItem } from '../reminders/inbox';
import { Modal, PixelButton } from './common';
import { PixelIcon } from './pixel/PixelIcon';

export function useInbox(): { items: InboxItem[]; unread: number } {
  const [items, setItems] = useState(inbox.list);
  useEffect(() => inbox.subscribe(() => setItems(inbox.list())), []);
  return { items, unread: items.filter((i) => !i.read).length };
}

function timeAgo(iso: string, now: number): string {
  const mins = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

const KIND_DOT: Record<InboxItem['kind'], string> = {
  MORNING: '#f2b705',
  EVENING: '#e03131',
  HABIT: '#3f9a43',
  TEST: '#339af0',
  FRIEND: '#ae3ec9',
};

/** Notification inbox opened from the bell. Marks everything read when it closes. */
export function NotificationCenter({ onClose, onOpenSettings }: { onClose: () => void; onOpenSettings: () => void }) {
  const { items } = useInbox();
  const now = Date.now();

  const close = () => {
    inbox.markAllRead();
    onClose();
  };

  return (
    <Modal title="Notifications" onClose={close}>
      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-6 text-center">
          <PixelIcon icon="bell" size={40} className="opacity-60" />
          <p className="font-semibold">No notifications yet</p>
          <p className="text-sm opacity-80">Quest reminders, the morning briefing, and streak alerts show up here.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <li
              key={item.id}
              className={`flex items-start gap-2.5 border-2 border-frame p-2 ${item.read ? 'bg-page' : 'bg-card'}`}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-frame bg-page">
                <PixelIcon icon={item.icon} size={24} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  {!item.read ? (
                    <span className="h-2 w-2 shrink-0" style={{ backgroundColor: KIND_DOT[item.kind] }} />
                  ) : null}
                  <span className="truncate font-semibold leading-tight">{item.title}</span>
                </span>
                <span className="block text-sm opacity-80">{item.body}</span>
                <span className="block text-xs opacity-60">{timeAgo(item.at, now)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <PixelButton onClick={() => inbox.clear()} disabled={items.length === 0}>
          Clear All
        </PixelButton>
        <PixelButton
          tone="primary"
          onClick={() => {
            inbox.markAllRead();
            onOpenSettings();
          }}
        >
          Settings
        </PixelButton>
      </div>
    </Modal>
  );
}
