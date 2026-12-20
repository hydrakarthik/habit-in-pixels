/// <reference lib="webworker" />
// Service worker for vite-plugin-pwa injectManifest mode.
// Built by the plugin, so it is excluded from tsconfig.json and type-checked separately.

import { precacheAndRoute } from 'workbox-precaching';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<string | { url: string; revision: string | null }> };

const DEFAULT_TITLE = 'Daily Quests Ready!';
const DEFAULT_BODY = 'Your quests await, adventurer.';
const DEFAULT_TAG = 'daily-quests';
const DEFAULT_URL = '/?view=today';
const ICON_PATH = '/icons/icon-192.png';
const BADGE_PATH = '/icons/badge-72.png';

interface PushPayload {
  title: string;
  body: string;
  tag: string;
  url: string;
}

/** Precache the app shell generated at build time. */
precacheAndRoute(self.__WB_MANIFEST);

function nonEmptyString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() !== '' ? value : fallback;
}

/** Reads the push JSON. Missing or malformed payloads fall back to the default quest reminder. */
function parsePushPayload(data: PushMessageData | null): PushPayload {
  const defaults: PushPayload = {
    title: DEFAULT_TITLE,
    body: DEFAULT_BODY,
    tag: DEFAULT_TAG,
    url: DEFAULT_URL,
  };
  if (!data) return defaults;

  let parsed: unknown;
  try {
    parsed = data.json();
  } catch {
    return defaults;
  }
  if (typeof parsed !== 'object' || parsed === null) return defaults;

  const payload = parsed as Partial<Record<keyof PushPayload, unknown>>;
  return {
    title: nonEmptyString(payload.title, DEFAULT_TITLE),
    body: nonEmptyString(payload.body, DEFAULT_BODY),
    tag: nonEmptyString(payload.tag, DEFAULT_TAG),
    url: nonEmptyString(payload.url, DEFAULT_URL),
  };
}

self.addEventListener('push', (event) => {
  const payload = parsePushPayload(event.data);
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: ICON_PATH,
      badge: BADGE_PATH,
      tag: payload.tag,
      data: { url: payload.url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const rawUrl = event.notification.data?.url;
  const targetUrl = new URL(nonEmptyString(rawUrl, DEFAULT_URL), self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = windowClients.find((client) => client.url === targetUrl);
      if (existing) {
        await existing.focus();
        return;
      }
      await self.clients.openWindow(targetUrl);
    })(),
  );
});
