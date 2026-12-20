import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

/**
 * Shared Supabase client, created on first use. Returns null when VITE_SUPABASE_URL or
 * VITE_SUPABASE_ANON_KEY is missing, so the app keeps working in Demo Mode.
 */
export function getSupabase(): SupabaseClient | null {
  if (client) return client;
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (!url || !key) return null;
  client = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'lifequest:supabase-auth' },
  });
  return client;
}
