import { DataError, fromAuthError } from './errors.ts'
import { authUserSchema, parseRow } from './rows.ts'
import { getEnv } from '@/lib/env.ts'
import { z } from '@/lib/zod.ts'
import { getSupabase, sessionStorageKey } from './supabaseClient.ts'
import type { AuthUser } from './types.ts'

/** Signed-in user from the locally stored session, or null. */
export async function readCurrentUser(): Promise<AuthUser | null> {
  const { data, error } = await getSupabase().auth.getSession()
  if (error) throw fromAuthError(error)
  const user = data.session?.user
  return user ? parseRow(authUserSchema, user) : null
}

const storedSessionSchema = z.object({ user: authUserSchema })

/**
 * The user of the session kept by the browser, read without the server.
 * Only to open the app without a connection, when the session cannot be
 * renewed: the server still checks every request, so this gives no access
 * to anything; it only lets the app show the local copy.
 */
export function readStoredUser(): AuthUser | null {
  try {
    const storage = (globalThis as { localStorage?: Storage }).localStorage
    const text = storage?.getItem(sessionStorageKey(getEnv().VITE_SUPABASE_URL))
    if (!text) return null
    const parsed = storedSessionSchema.safeParse(JSON.parse(text))
    return parsed.success ? parsed.data.user : null
  } catch {
    return null
  }
}

export async function requireCurrentUser(): Promise<AuthUser> {
  const user = await readCurrentUser()
  if (!user) throw new DataError('not_signed_in')
  return user
}
