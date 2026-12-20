import { LocalCommunity } from './community';
import { SupabaseFriends, type FriendsService } from './friends';
import { getSupabase } from './supabaseClient';
import { LocalRepository } from './LocalRepository';

/** True when both Supabase environment variables are set, so Cloud Mode can be offered. */
export function hasCloudConfig(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return Boolean(url && key);
}

/**
 * Demo Mode adapter. Cloud Mode will add a SupabaseRepository (task 5.3) that implements the same
 * QuestRepository interface, and the app will pick it after sign-in. Until then every session runs
 * through LocalRepository.
 */
export const localRepository = new LocalRepository();

/** Demo Mode friends leaderboard. A Supabase adapter will implement CommunityRepository later. */
export const localCommunity = new LocalCommunity();

/**
 * Real friends and friend requests through Supabase. Null when the Supabase keys are missing,
 * in which case the Friends tab falls back to the sample leaderboard above.
 * Quests still live on this device; only the friends data goes to the server.
 */
const sb = getSupabase();
export const cloudFriends: FriendsService | null = sb ? new SupabaseFriends(sb) : null;
