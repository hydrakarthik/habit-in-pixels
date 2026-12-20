import { LocalCommunity } from './community';
import { SupabaseFriends, type FriendsService } from './friends';
import { getSupabase } from './supabaseClient';
import { LocalRepository } from './LocalRepository';
import { SupabaseRepository } from './SupabaseRepository';

/** True when both Supabase environment variables are set, so Cloud Mode can be offered. */
export function hasCloudConfig(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return Boolean(url && key);
}

/** Demo Mode adapter. Quests live in this browser's LocalStorage under the demo player. */
export const localRepository = new LocalRepository();

/** Demo Mode friends leaderboard. A Supabase adapter will implement CommunityRepository later. */
export const localCommunity = new LocalCommunity();

/**
 * Real friends and friend requests through Supabase. Null when the Supabase keys are missing,
 * in which case the Friends tab falls back to the sample leaderboard above.
 */
const sb = getSupabase();
export const cloudFriends: FriendsService | null = sb ? new SupabaseFriends(sb) : null;

/** Cloud Mode adapter. The app uses it whenever a Supabase account is signed in. Null without keys. */
export const cloudRepository: SupabaseRepository | null = sb ? new SupabaseRepository(sb) : null;
