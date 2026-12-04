import { describe, expect, it } from 'vitest'
import { DataError } from './errors.ts'
import {
  newInviteRowsSchema,
  openInviteRowSchema,
  parseRow,
  profileRowSchema,
} from './rows.ts'

const ID = '6f1b2c4e-0c1a-4f7e-9a51-2b0c8f3d9e10'

describe('row schemas', () => {
  it('converts a profile row', () => {
    expect(
      parseRow(profileRowSchema, {
        user_id: ID,
        display_name: null,
        timezone: 'Europe/Rome',
      }),
    ).toEqual({ userId: ID, displayName: null, timezone: 'Europe/Rome' })
  })

  it('converts the create_invite() result', () => {
    const invite = parseRow(newInviteRowsSchema, [
      {
        invite_id: ID,
        invite_code: 'ABCD-EFGH-JK23',
        invite_expires_at: '2026-12-06T22:13:14.889877+00:00',
      },
    ])
    expect(invite.code).toBe('ABCD-EFGH-JK23')
    expect(invite.expiresAt.toISOString()).toBe('2026-12-06T22:13:14.889Z')
  })

  it.each([
    ['no rows', []],
    [
      'bad code',
      [
        {
          invite_id: ID,
          invite_code: 'abcd',
          invite_expires_at: '2026-12-06T22:13:14Z',
        },
      ],
    ],
  ])('refuses an unexpected create_invite() result (%s)', (_label, data) => {
    expect(() => parseRow(newInviteRowsSchema, data)).toThrow(DataError)
  })

  it('refuses an invalid date', () => {
    expect(() =>
      parseRow(openInviteRowSchema, { id: ID, expires_at: 'domani' }),
    ).toThrow(DataError)
  })

  it('does not put the received data into the error', () => {
    try {
      parseRow(profileRowSchema, { user_id: 'dato-privato' })
      expect.unreachable()
    } catch (error) {
      expect(String(error)).not.toContain('dato-privato')
    }
  })
})
