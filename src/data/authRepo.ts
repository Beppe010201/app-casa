import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { DataError, fromAuthError, fromRedeemErrorCode } from './errors.ts'
import { authUserSchema, parseRow, redeemErrorBodySchema } from './rows.ts'
import { readCurrentUser, requireCurrentUser } from './session.ts'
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

/** Signs out on this device only. */
async function signOut(): Promise<void> {
  const { error } = await getSupabase().auth.signOut({ scope: 'local' })
  if (error) throw fromAuthError(error)
}

/**
 * Calls back with the signed-in user (or null) now and at every change.
 * Returns the function that stops listening.
 * The callback must not call other repositories synchronously (Supabase rule).
 */
function onAuthChange(callback: (user: AuthUser | null) => void): () => void {
  const { data } = getSupabase().auth.onAuthStateChange((_event, session) => {
    const parsed = authUserSchema.safeParse(session?.user)
    callback(parsed.success ? parsed.data : null)
  })
  return () => data.subscription.unsubscribe()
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
