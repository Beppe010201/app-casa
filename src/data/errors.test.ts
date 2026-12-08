import { describe, expect, it } from 'vitest'
import {
  fromAuthError,
  fromDatabaseError,
  fromRedeemErrorCode,
} from './errors.ts'

describe('fromAuthError', () => {
  it.each([
    [{ code: 'invalid_credentials', status: 400 }, 'invalid_credentials'],
    [{ code: 'same_password', status: 422 }, 'same_password'],
    [{ code: 'weak_password', status: 422 }, 'weak_password'],
    [{ code: 'over_request_rate_limit', status: 429 }, 'rate_limited'],
    [{ code: 'session_not_found', status: 403 }, 'not_signed_in'],
    [{ name: 'AuthSessionMissingError', status: 400 }, 'not_signed_in'],
    [{ name: 'AuthRetryableFetchError', status: 0 }, 'network'],
    [{ code: 'mai_visto', status: 500 }, 'unknown'],
    [{}, 'unknown'],
  ])('%o -> %s', (error, expected) => {
    expect(fromAuthError(error).code).toBe(expected)
  })
})

describe('fromDatabaseError', () => {
  it.each([
    [
      { code: 'P0001', message: 'already_in_household' },
      'already_in_household',
    ],
    [{ code: '42501', message: 'not_household_owner' }, 'not_allowed'],
    [{ code: 'P0002', message: 'invite_not_found' }, 'not_found'],
    [{ code: '22023', message: 'invalid_timezone' }, 'invalid_request'],
    [
      { code: '42501', message: 'permission denied for table x' },
      'not_allowed',
    ],
    [
      { code: '23514', message: 'new row violates check constraint' },
      'invalid_request',
    ],
    [{ code: 'PGRST116', message: 'no rows' }, 'not_found'],
    [{ code: '23505', message: 'duplicate key value' }, 'already_exists'],
    [{ code: '23503', message: 'violates foreign key' }, 'not_found'],
    [{ code: '', message: 'TypeError: Failed to fetch' }, 'network'],
    [{ code: 'XX000', message: 'boom' }, 'unknown'],
  ])('%o -> %s', (error, expected) => {
    expect(fromDatabaseError(error).code).toBe(expected)
  })

  it('never copies the message into the error', () => {
    const error = fromDatabaseError({ code: 'XX000', message: 'dato privato' })
    expect(error.message).not.toContain('dato privato')
  })
})

describe('fromRedeemErrorCode', () => {
  it.each([
    ['invalid_invite', 'invalid_invite'],
    ['email_taken', 'email_taken'],
    ['weak_password', 'weak_password'],
    ['invalid_request', 'invalid_request'],
    ['server_error', 'unknown'],
    [undefined, 'unknown'],
  ])('%s -> %s', (code, expected) => {
    expect(fromRedeemErrorCode(code).code).toBe(expected)
  })
})
