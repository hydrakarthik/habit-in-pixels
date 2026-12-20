import { useCallback, useEffect, useRef, useState } from 'react';
import type { Connection, FriendsService, MyCommunityProfile, PublishedStats } from '../data/friends';
import { deliverNotification } from './NotificationBanner';

const POLL_MS = 30_000;

export interface FriendsState {
  status: 'loading' | 'signed-out' | 'ready' | 'error';
  error: string | null;
  me: MyCommunityProfile | null;
  connections: Connection[];
  incomingCount: number;
  refresh: () => Promise<void>;
}

/**
 * Keeps the community profile and connections fresh: on sign-in, on realtime request changes,
 * every 30 seconds, and when the app returns to the foreground. New incoming requests and newly
 * accepted requests are announced with an in-app notification.
 */
export function useFriends(
  service: FriendsService | null,
  identity: { name: string; avatarId: string },
  stats: PublishedStats,
): FriendsState {
  const [status, setStatus] = useState<FriendsState['status']>(service ? 'loading' : 'signed-out');
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<MyCommunityProfile | null>(null);
  const [connections, setConnections] = useState<Connection[]>([]);
  const known = useRef<Map<string, Connection['relation']> | null>(null);
  const identityRef = useRef(identity);
  identityRef.current = identity;

  const refresh = useCallback(async () => {
    if (!service) return;
    try {
      const account = await service.getAccount();
      if (!account) {
        setStatus('signed-out');
        setMe(null);
        setConnections([]);
        known.current = null;
        return;
      }
      const profile = await service.ensureProfile(identityRef.current.name, identityRef.current.avatarId);
      const list = await service.listConnections();
      setMe(profile);
      setConnections(list);
      setStatus('ready');
      setError(null);
      announceChanges(known, list);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus('error');
    }
  }, [service]);

  useEffect(() => {
    if (!service) {
      setStatus('signed-out');
      return;
    }
    setStatus((s) => (s === 'ready' ? s : 'loading'));
    void refresh();
    const off = service.subscribe(() => void refresh());
    const id = window.setInterval(() => void refresh(), POLL_MS);
    const onVisible = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      off();
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [service, refresh]);

  // Publish stats while sharing is on. Debounced so checking several quests sends one update.
  const sharing = me?.sharing ?? false;
  useEffect(() => {
    if (!service || !sharing) return;
    const id = window.setTimeout(() => void service.publishStats(stats).catch(() => undefined), 1500);
    return () => window.clearTimeout(id);
  }, [service, sharing, stats.level, stats.streak, stats.weeklyXp]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the shared avatar in step with the one picked in the HUD.
  useEffect(() => {
    if (!service || !me || me.avatarId === identity.avatarId) return;
    void service.updateProfile({ avatarId: identity.avatarId }).then(refresh).catch(() => undefined);
  }, [service, me, identity.avatarId, refresh]);

  return {
    status,
    error,
    me,
    connections,
    incomingCount: connections.filter((c) => c.relation === 'INCOMING').length,
    refresh,
  };
}

/** Notifies about requests that are new since the last refresh. The first load only sets a baseline. */
function announceChanges(known: { current: Map<string, Connection['relation']> | null }, list: Connection[]) {
  const before = known.current;
  known.current = new Map(list.map((c) => [c.requestId, c.relation]));
  if (!before) return;
  for (const c of list) {
    const prev = before.get(c.requestId);
    if (c.relation === 'INCOMING' && prev === undefined) {
      void deliverNotification({
        kind: 'FRIEND',
        icon: 'friends',
        title: `${c.displayName} wants to be friends`,
        body: 'Open Friends to accept or decline.',
      });
    } else if (c.relation === 'FRIEND' && prev === 'OUTGOING') {
      void deliverNotification({
        kind: 'FRIEND',
        icon: 'friends',
        title: `${c.displayName} accepted your request`,
        body: 'You can now see each other on the leaderboard.',
      });
    }
  }
}
