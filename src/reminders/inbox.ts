import { newId } from '../data/id';

/** In-app notification history shown in the notification center. Stored on this device only. */
export type InboxKind = 'MORNING' | 'EVENING' | 'HABIT' | 'TEST' | 'FRIEND';

export interface InboxItem {
  id: string;
  kind: InboxKind;
  title: string;
  body: string;
  /** Pixel icon key. */
  icon: string;
  at: string;
  read: boolean;
}

export const INBOX_KEY = 'lifequest:inbox';
const MAX_ITEMS = 50;
const listeners = new Set<() => void>();

function read(): InboxItem[] {
  try {
    return JSON.parse(localStorage.getItem(INBOX_KEY) ?? '[]') as InboxItem[];
  } catch {
    return [];
  }
}

function write(items: InboxItem[]): void {
  localStorage.setItem(INBOX_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
  for (const l of listeners) l();
}

export const inbox = {
  list: read,
  unreadCount: () => read().filter((i) => !i.read).length,
  add(item: Omit<InboxItem, 'id' | 'at' | 'read'>, now: Date = new Date()): InboxItem {
    const full: InboxItem = { ...item, id: newId(), at: now.toISOString(), read: false };
    write([full, ...read()]);
    return full;
  },
  markAllRead(): void {
    write(read().map((i) => ({ ...i, read: true })));
  },
  clear(): void {
    write([]);
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
