// Errors of the data layer. The UI shows a message chosen from the code;
// a DataError never contains data typed by the user.

export type DataErrorCode =
  | 'invalid_credentials'
  | 'wrong_password'
  | 'same_password'
  | 'weak_password'
  | 'not_signed_in'
  | 'not_allowed'
  | 'not_found'
  | 'already_exists'
  | 'already_in_household'
  | 'invalid_invite'
  | 'email_taken'
  | 'invalid_request'
  | 'rate_limited'
  | 'network'
  | 'unknown'

export class DataError extends Error {
  readonly code: DataErrorCode
  constructor(code: DataErrorCode) {
    super(code)
    this.name = 'DataError'
    this.code = code
  }
}

/** Shape shared by Supabase Auth errors (only the fields we read). */
interface AuthErrorLike {
  name?: string
  code?: string
  status?: number
}

const AUTH_CODES: Record<string, DataErrorCode> = {
  invalid_credentials: 'invalid_credentials',
  same_password: 'same_password',
  weak_password: 'weak_password',
  over_request_rate_limit: 'rate_limited',
  over_email_send_rate_limit: 'rate_limited',
  session_not_found: 'not_signed_in',
  refresh_token_not_found: 'not_signed_in',
  reauthentication_needed: 'not_allowed',
}

export function fromAuthError(error: AuthErrorLike): DataError {
  if (error.name === 'AuthRetryableFetchError' || error.status === 0) {
    return new DataError('network')
  }
  if (error.name === 'AuthSessionMissingError')
    return new DataError('not_signed_in')
  return new DataError((error.code && AUTH_CODES[error.code]) || 'unknown')
}

/** Shape of PostgREST errors (only the fields we read). */
interface DatabaseErrorLike {
  code?: string
  message?: string
}

// Messages raised on purpose by our SQL functions (supabase/migrations/)
const DATABASE_MESSAGES: Record<string, DataErrorCode> = {
  not_authenticated: 'not_signed_in',
  already_in_household: 'already_in_household',
  not_household_owner: 'not_allowed',
  invite_not_found: 'not_found',
  invalid_timezone: 'invalid_request',
}

const DATABASE_CODES: Record<string, DataErrorCode> = {
  '42501': 'not_allowed', // insufficient privilege
  '23514': 'invalid_request', // CHECK constraint
  '23502': 'invalid_request', // NOT NULL
  '22023': 'invalid_request', // invalid parameter
  '22001': 'invalid_request', // value too long
  '23505': 'already_exists', // UNIQUE (e.g. two categories with the same name)
  '23503': 'not_found', // FOREIGN KEY (e.g. the list was just deleted on another device)
  PGRST116: 'not_found', // .single() found no row
  PGRST301: 'not_signed_in', // JWT expired or invalid
}

export function fromDatabaseError(error: DatabaseErrorLike): DataError {
  const byMessage = error.message ? DATABASE_MESSAGES[error.message] : undefined
  if (byMessage) return new DataError(byMessage)
  // PostgREST always sends a code: none means the request never arrived
  if (!error.code) return new DataError('network')
  return new DataError(DATABASE_CODES[error.code] ?? 'unknown')
}

/** Error codes returned by the redeem-invite Edge Function. */
export function fromRedeemErrorCode(code: string | undefined): DataError {
  switch (code) {
    case 'invalid_invite':
    case 'email_taken':
    case 'weak_password':
    case 'invalid_request':
      return new DataError(code)
    default:
      return new DataError('unknown')
  }
}
