import type { SupabaseClient } from '@supabase/supabase-js';
import { isValidCode, normalizeCode } from './community';

/** Player-chosen identity and opt-in stats published to friends. */
export interface MyCommunityProfile {
  userId: string;
  email: string | null;
  friendCode: string;
  displayName: string;
  avatarId: string;
  sharing: boolean;
}

export interface PublishedStats {
  level: number;
  streak: number;
  weeklyXp: number;
}

export type Relation = 'FRIEND' | 'INCOMING' | 'OUTGOING';

export interface Connection {
  requestId: string;
  relation: Relation;
  userId: string;
  displayName: string;
  avatarId: string;
  friendCode: string;
  /** True only for friends who chose to share. Stats are null otherwise. */
  sharing: boolean;
  level: number | null;
  streak: number | null;
  weeklyXp: number | null;
  createdAt: string;
}

export type SendResult = 'SENT' | 'ACCEPTED' | 'ALREADY_FRIENDS' | 'ALREADY_SENT';

export interface FriendsService {
  /** Current account, or null when signed out. */
  getAccount(): Promise<{ userId: string; email: string | null } | null>;
  signIn(email: string, password: string): Promise<void>;
  /** Returns true when the account still needs email confirmation before it can sign in. */
  signUp(email: string, password: string): Promise<{ needsConfirmation: boolean }>;
  signOut(): Promise<void>;

  /** Creates the community profile on first use. */
  ensureProfile(defaultName: string, avatarId: string): Promise<MyCommunityProfile>;
  updateProfile(patch: Partial<Pick<MyCommunityProfile, 'displayName' | 'avatarId' | 'sharing'>>): Promise<void>;
  publishStats(stats: PublishedStats): Promise<void>;

  listConnections(): Promise<Connection[]>;
  sendRequest(code: string): Promise<SendResult>;
  respond(requestId: string, accept: boolean): Promise<void>;
  /** Cancels an outgoing request or removes a friend. */
  remove(otherUserId: string): Promise<void>;

  /** Called on sign-in or sign-out, and whenever a request involving the player changes. */
  subscribe(listener: (event: 'auth' | 'requests') => void): () => void;
}

/** Turns Supabase and Postgres errors into short messages for the player. */
export function friendlyError(e: unknown): Error {
  const msg = e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  if (/Invalid login credentials/i.test(msg)) return new Error('Wrong email or password.');
  if (/Email not confirmed/i.test(msg)) return new Error('Confirm your email first. Check your inbox for the link.');
  if (/already registered/i.test(msg)) return new Error('That email already has an account. Sign in instead.');
  if (/Password should be/i.test(msg)) return new Error('Password must be at least 6 characters.');
  if (/function .* does not exist|relation .* does not exist|schema cache/i.test(msg)) {
    return new Error('The friends tables are missing. Run supabase/friends.sql in the Supabase SQL Editor.');
  }
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return new Error('No connection to the server.');
  return new Error(msg);
}

type Row = {
  request_id: string;
  relation: Relation;
  other_user: string;
  display_name: string;
  avatar_id: string;
  friend_code: string;
  sharing: boolean;
  level: number | null;
  streak: number | null;
  weekly_xp: number | null;
  created_at: string;
};

export class SupabaseFriends implements FriendsService {
  private readonly listeners = new Set<(event: 'auth' | 'requests') => void>();
  private channel: ReturnType<SupabaseClient['channel']> | null = null;

  constructor(private readonly sb: SupabaseClient) {
    sb.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED') return;
      this.resubscribe(session?.user.id ?? null);
      this.emit('auth');
    });
  }

  async getAccount() {
    const { data } = await this.sb.auth.getSession();
    const user = data.session?.user;
    return user ? { userId: user.id, email: user.email ?? null } : null;
  }

  async signIn(email: string, password: string) {
    const { error } = await this.sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw friendlyError(error);
  }

  async signUp(email: string, password: string) {
    const { data, error } = await this.sb.auth.signUp({ email: email.trim(), password });
    if (error) throw friendlyError(error);
    return { needsConfirmation: data.session === null };
  }

  async signOut() {
    const { error } = await this.sb.auth.signOut();
    if (error) throw friendlyError(error);
  }

  async ensureProfile(defaultName: string, avatarId: string): Promise<MyCommunityProfile> {
    const account = await this.getAccount();
    if (!account) throw new Error('Sign in first.');
    const { data, error } = await this.sb.rpc('ensure_community_profile', {
      p_name: defaultName.slice(0, 20),
      p_avatar: avatarId,
    });
    if (error) throw friendlyError(error);
    const row = data as { friend_code: string; display_name: string; avatar_id: string; sharing: boolean };
    return {
      userId: account.userId,
      email: account.email,
      friendCode: row.friend_code,
      displayName: row.display_name,
      avatarId: row.avatar_id,
      sharing: row.sharing,
    };
  }

  async updateProfile(patch: Partial<Pick<MyCommunityProfile, 'displayName' | 'avatarId' | 'sharing'>>) {
    const account = await this.getAccount();
    if (!account) throw new Error('Sign in first.');
    const row: Record<string, unknown> = {};
    if (patch.displayName !== undefined) {
      const name = patch.displayName.trim();
      if (name.length < 1 || name.length > 20) throw new Error('Names must be 1 to 20 characters.');
      row.display_name = name;
    }
    if (patch.avatarId !== undefined) row.avatar_id = patch.avatarId;
    if (patch.sharing !== undefined) row.sharing = patch.sharing;
    const { error } = await this.sb.from('community_profiles').update(row).eq('user_id', account.userId);
    if (error) throw friendlyError(error);
  }

  async publishStats(stats: PublishedStats) {
    const account = await this.getAccount();
    if (!account) return;
    const clamp = (n: number, max: number) => Math.max(0, Math.min(max, Math.round(n)));
    const { error } = await this.sb
      .from('community_profiles')
      .update({
        level: Math.max(1, clamp(stats.level, 1000)),
        streak: clamp(stats.streak, 100000),
        weekly_xp: clamp(stats.weeklyXp, 100000),
      })
      .eq('user_id', account.userId);
    if (error) throw friendlyError(error);
  }

  async listConnections(): Promise<Connection[]> {
    const { data, error } = await this.sb.rpc('list_connections');
    if (error) throw friendlyError(error);
    return ((data ?? []) as Row[]).map((r) => ({
      requestId: r.request_id,
      relation: r.relation,
      userId: r.other_user,
      displayName: r.display_name,
      avatarId: r.avatar_id,
      friendCode: r.friend_code,
      sharing: r.sharing,
      level: r.level,
      streak: r.streak,
      weeklyXp: r.weekly_xp,
      createdAt: r.created_at,
    }));
  }

  async sendRequest(rawCode: string): Promise<SendResult> {
    const code = normalizeCode(rawCode);
    if (!isValidCode(code)) throw new Error('Friend codes look like HIP-7K2P.');
    const { data, error } = await this.sb.rpc('send_friend_request', { p_code: code });
    if (error) throw friendlyError(error);
    return data as SendResult;
  }

  async respond(requestId: string, accept: boolean) {
    const { error } = await this.sb.rpc('respond_friend_request', { p_request: requestId, p_accept: accept });
    if (error) throw friendlyError(error);
  }

  async remove(otherUserId: string) {
    const { error } = await this.sb.rpc('remove_friend', { p_other: otherUserId });
    if (error) throw friendlyError(error);
  }

  subscribe(listener: (event: 'auth' | 'requests') => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: 'auth' | 'requests') {
    for (const l of this.listeners) l(event);
  }

  /** Listens for request rows sent to or from the player. RLS limits rows to their own. */
  private resubscribe(userId: string | null) {
    if (this.channel) {
      void this.sb.removeChannel(this.channel);
      this.channel = null;
    }
    if (!userId) return;
    this.channel = this.sb
      .channel(`friend-requests-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friend_requests', filter: `to_user=eq.${userId}` }, () =>
        this.emit('requests'),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friend_requests', filter: `from_user=eq.${userId}` }, () =>
        this.emit('requests'),
      )
      .subscribe();
  }
}
