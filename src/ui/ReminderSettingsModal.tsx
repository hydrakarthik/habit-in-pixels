import { useState } from 'react';
import type { ReminderSettingsPatch } from '../data/QuestRepository';
import type { UserProfile } from '../domain/types';
import { InstallHint } from '../pwa/InstallHint';
import { needsHomeScreenHint } from '../pwa/homeScreenHint';
import {
  notificationPermission,
  requestPermission,
  subscribePush,
  systemNotificationsBlockedByHttp,
} from '../pwa/notifications';
import { errorText, Modal, PixelButton, toast } from './common';
import { deliverNotification } from './NotificationBanner';
import { PixelIcon } from './pixel/PixelIcon';
import { playSfx, type Sfx } from './sound';

interface Props {
  profile: UserProfile;
  onSave: (patch: ReminderSettingsPatch) => Promise<unknown>;
  onSavePush: (label: string, sub: PushSubscriptionJSON) => Promise<unknown>;
  onClose: () => void;
}

function deviceLabel(): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad/.test(ua)) return 'iOS device';
  if (/Android/.test(ua)) return 'Android device';
  if (/Mac/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows PC';
  return 'Browser';
}

export function ReminderSettingsModal({ profile, onSave, onSavePush, onClose }: Props) {
  const [enabled, setEnabled] = useState(profile.notificationsEnabled);
  const [morning, setMorning] = useState(profile.morningReminderTime);
  const [evening, setEvening] = useState(profile.eveningStreakAlertTime);
  const [permission, setPermission] = useState(notificationPermission());
  const [hintDismissed, setHintDismissed] = useState(false);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const httpBlocked = systemNotificationsBlockedByHttp();
  const showHint = needsHomeScreenHint() && !hintDismissed;

  async function enablePhone() {
    const p = await requestPermission();
    setPermission(p);
    if (p !== 'granted') {
      toast('Phone notifications were not allowed.', 'error');
      return;
    }
    setEnabled(true);
    playSfx('success');
    try {
      const sub = await subscribePush();
      if (sub) await onSavePush(deviceLabel(), sub);
    } catch (e) {
      toast(errorText(e), 'error');
    }
  }

  async function save() {
    try {
      await onSave({
        notificationsEnabled: enabled,
        morningReminderTime: morning,
        eveningStreakAlertTime: evening,
        timezone,
      });
      playSfx('success');
      toast(enabled ? 'Reminders are on.' : 'Reminders are off.');
      onClose();
    } catch (e) {
      toast(errorText(e), 'error');
    }
  }

  async function test() {
    const { system } = await deliverNotification({
      kind: 'TEST',
      icon: 'bell',
      title: 'Daily Quests Ready!',
      body: testBody(permission),
    });
    if (!system && permission === 'granted') toast('Phone notification could not be shown here; in-app alert sent.');
  }

  const field = 'shrink-0 border-4 border-frame bg-page px-2 py-1 text-sm text-ink';

  return (
    <Modal title="Reminders" onClose={onClose}>
      <div className="flex flex-col gap-4">
        {showHint ? <InstallHint onDismiss={() => setHintDismissed(true)} /> : null}

        {/* Master switch for in-app reminders. Works without any browser permission. */}
        <label className="flex items-center justify-between gap-3 border-4 border-frame bg-card p-3">
          <span className="min-w-0">
            <span className="block font-semibold">Quest reminders</span>
            <span className="block text-sm opacity-80">Pop-up alerts with sound while the app is open.</span>
          </span>
          <input
            type="checkbox"
            className="h-6 w-6 shrink-0 accent-[var(--color-progress)]"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
        </label>

        <TimeRow
          icon="sun"
          title="Morning Briefing"
          sub="Wake-up fanfare"
          sound="morning"
          value={morning}
          onChange={(v) => setMorning(v || '08:00')}
          field={field}
        />
        <TimeRow
          icon="flame"
          title="Evening Streak Alert"
          sub="Alarm, only if quests are left"
          sound="alarm"
          value={evening}
          onChange={(v) => setEvening(v || '20:30')}
          field={field}
        />
        <p className="flex items-center justify-between gap-2 text-sm">
          <span className="opacity-80">Quest reminders use each quest&apos;s own time.</span>
          <SoundPreview sound="reminder" />
        </p>

        {/* Phone (system) notifications */}
        <div className="border-2 border-dashed border-frame p-3">
          <p className="font-semibold">Phone notifications</p>
          {httpBlocked ? (
            <p className="mt-1 text-sm opacity-85">
              Your phone blocks these on this <span className="font-mono">http://</span> test link. They turn on
              once the app is hosted on HTTPS. In-app alerts with sound already work.
            </p>
          ) : permission === 'granted' ? (
            <p className="mt-1 text-sm text-progress">On for this device ✓</p>
          ) : permission === 'denied' ? (
            <p className="mt-1 text-sm opacity-85">
              Blocked. Open the browser&apos;s site settings, allow notifications for this site, then reload.
            </p>
          ) : permission === 'unsupported' ? (
            <p className="mt-1 text-sm opacity-85">This browser does not support phone notifications.</p>
          ) : (
            <PixelButton tone="primary" className="mt-2 w-full" disabled={showHint} onClick={enablePhone}>
              Allow Phone Notifications
            </PixelButton>
          )}
        </div>

        <p className="text-xs opacity-70">Time zone: {timezone}</p>

        <div className="flex flex-col gap-2">
          <PixelButton onClick={test} className="w-full">
            Send Test Notification
          </PixelButton>
          <div className="grid grid-cols-2 gap-2">
            <PixelButton onClick={onClose}>Cancel</PixelButton>
            <PixelButton tone="primary" onClick={save}>
              Save
            </PixelButton>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function testBody(permission: string): string {
  return permission === 'granted'
    ? 'This is a test. You will get alerts like this on this device.'
    : 'This is an in-app test alert. Your quests await, adventurer!';
}

function TimeRow(props: {
  icon: string;
  title: string;
  sub: string;
  sound: Sfx;
  value: string;
  onChange: (v: string) => void;
  field: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-frame bg-page">
        <PixelIcon icon={props.icon} size={24} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-tight">{props.title}</span>
        <span className="block text-sm opacity-75">{props.sub}</span>
      </span>
      <SoundPreview sound={props.sound} />
      <input
        type="time"
        aria-label={`${props.title} time`}
        className={props.field}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </div>
  );
}

/** Plays the reminder sound so the player can learn which alert is which. */
function SoundPreview({ sound }: { sound: Sfx }) {
  return (
    <button
      type="button"
      data-sfx="none"
      aria-label="Preview sound"
      title="Preview sound"
      onClick={() => playSfx(sound)}
      className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-frame bg-page"
    >
      <PixelIcon icon="sound" size={16} />
    </button>
  );
}
