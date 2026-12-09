import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getEnv } from '@/lib/env.ts'

let client: SupabaseClient | undefined

/**
 * Where the browser keeps the session. Same value as the Supabase default,
 * written here so a library update cannot change it (that would sign
 * everybody out) and so session.ts can read it without a connection.
 */
export function sessionStorageKey(supabaseUrl: string): string {
  return `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`
}

/** Single shared client, created on first use. Only for files in src/data/. */
export function getSupabase(): SupabaseClient {
  if (!client) {
    const env = getEnv()
    client = createClient(
      env.VITE_SUPABASE_URL,
      env.VITE_SUPABASE_PUBLISHABLE_KEY,
      { auth: { storageKey: sessionStorageKey(env.VITE_SUPABASE_URL) } },
    )
  }
  return client
}
