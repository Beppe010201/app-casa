import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { DataError, fromAuthError, fromRedeemErrorCode } from './errors.ts'
import { localStore } from './local/localStore.ts'
import { authUserSchema, parseRow, redeemErrorBodySchema } from './rows.ts'
import {
  readCurrentUser,
  readStoredUser,
  requireCurrentUser,
} from './session.ts'
import { getSupabase } from './supabaseClient.ts'
import type { AuthUser, RedeemInviteInput } from './types.ts'

async function signIn(email: string, password: string): Promise<AuthUser> {
  const { data, error } = await getSupabase().auth.signInWithPassword({
    email,
    password,
  })
  if (error) throw fromAuthError(error)
  return parseRow(authUserSchema, data.user)
}

/** Signs out on this device only, and deletes the local copy of the data. */
async function signOut(): Promise<void> {
  const user = await readCurrentUser().catch(() => null)
  const { error } = await getSupabase().auth.signOut({ scope: 'local' })
  if (error) throw fromAuthError(error)
  // If it cannot be deleted now, the next start with an account deletes it
  if (user) await localStore.remove(user.id).catch(() => undefined)
}

/**
 * Calls back with the signed-in user (or null) now and at every change.
 * Returns the function that stops listening.
 * The callback must not call other repositories synchronously (Supabase rule).
 */
function onAuthChange(callback: (user: AuthUser | null) => void): () => void {
  let active = true
  const supabase = getSupabase()
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    const parsed = authUserSchema.safeParse(session?.user)
    if (parsed.success || event !== 'INITIAL_SESSION') {
      callback(parsed.success ? parsed.data : null)
      return
    }
    // At start without a connection, an expired session cannot be renewed and
    // Supabase reports "nobody". If that is the reason, keep the saved user:
    // the app shows the local copy, and Supabase renews the session by itself
    // when the connection is back. Checked outside the callback (Supabase rule).
    setTimeout(() => {
      void offlineUser().then((user) => {
        if (active) callback(user)
      })
    }, 0)
  })
  return () => {
    active = false
    data.subscription.unsubscribe()
  }
}

/** The saved user if the session failed only for lack of connection, else null. */
async function offlineUser(): Promise<AuthUser | null> {
  const { error } = await getSupabase().auth.getSession()
  if (!error || fromAuthError(error).code !== 'network') return null
  return readStoredUser()
}

/**
 * Changes the password after checking the current one.
 * The check is a sign-in with the current password: it works whatever the
 * server settings. The current password is also sent to the server, which
 * verifies it too when "require current password" is enabled.
 */
async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = await requireCurrentUser()
  const supabase = getSupabase()

  const check = await supabase.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  })
  if (check.error) {
    const error = fromAuthError(check.error)
    throw error.code === 'invalid_credentials'
      ? new DataError('wrong_password')
      : error
  }

  const { error } = await supabase.auth.updateUser({
    password: newPassword,
    current_password: currentPassword,
  })
  if (error) throw fromAuthError(error)
}

/** Creates the account with an invite code (Edge Function), then signs in. */
async function redeemInvite(input: RedeemInviteInput): Promise<AuthUser> {
  const { error } = await getSupabase().functions.invoke('redeem-invite', {
    body: input,
  })
  if (error) {
    if (error instanceof FunctionsFetchError) throw new DataError('network')
    if (error instanceof FunctionsHttpError) {
      const body: unknown = await (error.context as Response)
        .json()
        .catch(() => undefined)
      const parsed = redeemErrorBodySchema.safeParse(body)
      throw fromRedeemErrorCode(parsed.success ? parsed.data.error : undefined)
    }
    throw new DataError('unknown')
  }
  return signIn(input.email, input.password)
}

export const authRepo = {
  signIn,
  signOut,
  onAuthChange,
  getCurrentUser: readCurrentUser,
  changePassword,
  redeemInvite,
}
