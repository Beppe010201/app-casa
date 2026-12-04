// Logic of the redeem-invite Edge Function, without Deno or Supabase code:
// every backend operation is passed in (RedeemDeps), so tests can use fakes.
//
// Privacy rules (docs/DECISIONI.md):
// * logs carry only fixed event names and backend error codes, never the
//   password, the invite code, the email, the name or the request body;
// * "email_taken" is returned only after the invite code proved valid, so it
//   reveals nothing to someone without an invite.

import { z } from 'zod'
import {
  DISPLAY_NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  isWellFormedInviteCode,
  normalizeInviteCode,
} from './inviteRules.ts'

export const redeemRequestSchema = z.object({
  code: z.string().max(40),
  displayName: z.string().trim().min(1).max(DISPLAY_NAME_MAX_LENGTH),
  email: z.string().trim().toLowerCase().max(EMAIL_MAX_LENGTH).pipe(z.email()),
  password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
})

export type RedeemErrorCode =
  | 'invalid_request'
  | 'invalid_invite'
  | 'email_taken'
  | 'weak_password'
  | 'server_error'

export interface RedeemResult {
  status: number
  body: { ok: true } | { ok: false; error: RedeemErrorCode }
}

/** Fixed event names: the only things the function ever logs. */
export type RedeemLogEvent =
  | 'redeemed'
  | 'invalid_request'
  | 'invalid_invite'
  | 'email_taken'
  | 'weak_password'
  | 'invite_check_failed'
  | 'create_user_failed'
  | 'redeem_failed'
  | 'rollback_failed'

export type CreateUserResult =
  | { ok: true; userId: string }
  | {
      ok: false
      reason: 'email_taken' | 'weak_password' | 'failed'
      errorCode?: string
    }

export interface RedeemDeps {
  /** True if the code is open and not expired (public.invite_is_valid). */
  isInviteValid(code: string): Promise<boolean>
  /** Creates a confirmed account; the name goes to the profile trigger. */
  createUser(
    email: string,
    password: string,
    displayName: string,
  ): Promise<CreateUserResult>
  /** Marks the invite used and adds the user as owner (public.redeem_invite). False if the code is no longer valid. */
  redeemInvite(code: string, userId: string): Promise<boolean>
  deleteUser(userId: string): Promise<void>
  /** errorCode: a backend error code such as "email_exists", never a message. */
  log(event: RedeemLogEvent, errorCode?: string): void
}

function fail(status: number, error: RedeemErrorCode): RedeemResult {
  return { status, body: { ok: false, error } }
}

/** An error that carries only a code safe to log (e.g. "rpc_PGRST202"). */
export class SafeError extends Error {
  readonly safeCode: string
  constructor(safeCode: string) {
    super(safeCode)
    this.name = 'SafeError'
    this.safeCode = safeCode
  }
}

/** Short, safe description of an error: its safe code, or its class name only. */
export function errorKind(error: unknown): string {
  if (error instanceof SafeError) return error.safeCode
  return error instanceof Error ? error.name : typeof error
}

export async function redeemInvite(
  input: unknown,
  deps: RedeemDeps,
): Promise<RedeemResult> {
  const parsed = redeemRequestSchema.safeParse(input)
  if (!parsed.success) {
    deps.log('invalid_request')
    return fail(400, 'invalid_request')
  }
  const { displayName, email, password } = parsed.data
  const code = normalizeInviteCode(parsed.data.code)

  // 1. The invite comes first: without a valid code nothing else is revealed
  if (!isWellFormedInviteCode(code)) {
    deps.log('invalid_invite')
    return fail(400, 'invalid_invite')
  }
  try {
    if (!(await deps.isInviteValid(code))) {
      deps.log('invalid_invite')
      return fail(400, 'invalid_invite')
    }
  } catch (error) {
    deps.log('invite_check_failed', errorKind(error))
    return fail(500, 'server_error')
  }

  // 2. The account
  let userId: string
  try {
    const created = await deps.createUser(email, password, displayName)
    if (!created.ok) {
      if (created.reason === 'email_taken') {
        deps.log('email_taken')
        return fail(409, 'email_taken')
      }
      if (created.reason === 'weak_password') {
        deps.log('weak_password')
        return fail(400, 'weak_password')
      }
      deps.log('create_user_failed', created.errorCode)
      return fail(500, 'server_error')
    }
    userId = created.userId
  } catch (error) {
    deps.log('create_user_failed', errorKind(error))
    return fail(500, 'server_error')
  }

  // 3. Invite used + membership, atomically; on failure remove the new account
  let redeemed = false
  let redeemError: string | undefined
  try {
    redeemed = await deps.redeemInvite(code, userId)
  } catch (error) {
    redeemError = errorKind(error)
  }
  if (redeemed) {
    deps.log('redeemed')
    return { status: 200, body: { ok: true } }
  }

  try {
    await deps.deleteUser(userId)
  } catch (error) {
    deps.log('rollback_failed', errorKind(error))
  }
  if (redeemError === undefined) {
    // Used or revoked between the check and now
    deps.log('invalid_invite')
    return fail(400, 'invalid_invite')
  }
  deps.log('redeem_failed', redeemError)
  return fail(500, 'server_error')
}
