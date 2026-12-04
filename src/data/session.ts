import { DataError, fromAuthError } from './errors.ts'
import { authUserSchema, parseRow } from './rows.ts'
import { getSupabase } from './supabaseClient.ts'
import type { AuthUser } from './types.ts'

/** Signed-in user from the locally stored session, or null. */
export async function readCurrentUser(): Promise<AuthUser | null> {
  const { data, error } = await getSupabase().auth.getSession()
  if (error) throw fromAuthError(error)
  const user = data.session?.user
  return user ? parseRow(authUserSchema, user) : null
}

export async function requireCurrentUser(): Promise<AuthUser> {
  const user = await readCurrentUser()
  if (!user) throw new DataError('not_signed_in')
  return user
}
