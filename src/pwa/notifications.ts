/** Browser notification helpers. Server push (Cloud Mode) plugs in through the repository later. */

export type PermissionState = NotificationPermission | 'unsupported';

export function notificationPermission(): PermissionState {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

export async function requestPermission(): Promise<PermissionState> {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.requestPermission();
}

/**
 * Subscribes this device to push with the VAPID public key, when a service worker and key exist.
 * Returns null when push is not available (for example in the dev server, where the worker is off).
 */
export async function subscribePush(): Promise<PushSubscriptionJSON | null> {
  const vapid = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
  if (!vapid || !('serviceWorker' in navigator) || !('PushManager' in window)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return null;
  const existing = await reg.pushManager.getSubscription();
  const sub =
    existing ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapid),
    }));
  return sub.toJSON();
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * Phone notifications need a secure context (HTTPS or localhost). On a plain http LAN address,
 * Chrome reports permission as denied without asking.
 */
export function systemNotificationsBlockedByHttp(): boolean {
  return typeof window !== 'undefined' && window.isSecureContext === false;
}

/**
 * Shows a system notification when permission is already granted. Never prompts and never throws.
 * Returns true when a notification was shown. Prefers the service worker, because Chrome on
 * Android does not allow `new Notification()` from a page.
 */
export async function showSystemNotification(title: string, body: string, tag: string): Promise<boolean> {
  if (notificationPermission() !== 'granted') return false;
  const options: NotificationOptions = { body, icon: '/icons/icon-192.png', tag, data: { url: '/?view=today' } };
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) {
      await reg.showNotification(title, options);
      return true;
    }
    const n = new Notification(title, options);
    n.onclick = () => {
      window.focus();
      window.history.replaceState(null, '', '/?view=today');
      window.dispatchEvent(new PopStateEvent('popstate'));
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
