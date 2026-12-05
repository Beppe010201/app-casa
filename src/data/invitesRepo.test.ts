import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from './errors.ts'
import { invitesRepo } from './invitesRepo.ts'
import {
  fail,
  fakeQueries,
  hasFilter,
  ok,
  stepArgs,
  type QueryCall,
  type QueryResult,
} from './testing/fakeSupabase.ts'

const INVITE = '44444444-4444-4444-8444-444444444444'
const EXPIRES = '2026-12-07T10:00:00+00:00'

const client = vi.hoisted(() => ({
  from: undefined as unknown,
  rpc: vi.fn(),
}))

vi.mock('./supabaseClient.ts', () => ({ getSupabase: () => client }))

let answer: (call: QueryCall) => QueryResult
let calls: QueryCall[]

beforeEach(() => {
  vi.resetAllMocks()
  const fake = fakeQueries((call) => answer(call))
  client.from = fake.from
  calls = fake.calls
})

describe('invitesRepo.getOpen', () => {
  it('asks only for open, unexpired invites and never for code_hash', async () => {
    answer = () => ok({ id: INVITE, expires_at: EXPIRES })
    const before = Date.now()

    expect(await invitesRepo.getOpen()).toEqual({
      id: INVITE,
      expiresAt: new Date(EXPIRES),
    })
    const call = calls[0]!
    expect(stepArgs(call, 'select')).toEqual(['id, expires_at'])
    expect(stepArgs(call, 'select')![0]).not.toContain('code_hash')
    expect(stepArgs(call, 'is')).toEqual(['used_at', null])
    expect(hasFilter(call, 'is', 'revoked_at')).toBe(true)
    const [column, since] = stepArgs(call, 'gt') as [string, string]
    expect(column).toBe('expires_at')
    expect(Date.parse(since)).toBeGreaterThanOrEqual(before - 1000)
  })

  it('returns null when there is no open invite', async () => {
    answer = () => ok(null)
    expect(await invitesRepo.getOpen()).toBeNull()
  })
})

describe('invitesRepo.create', () => {
  it('returns the code shown once', async () => {
    client.rpc.mockResolvedValue(
      ok([
        {
          invite_id: INVITE,
          invite_code: 'ABCD-EFGH-JK23',
          invite_expires_at: EXPIRES,
        },
      ]),
    )
    expect(await invitesRepo.create()).toEqual({
      id: INVITE,
      code: 'ABCD-EFGH-JK23',
      expiresAt: new Date(EXPIRES),
    })
    expect(client.rpc).toHaveBeenCalledWith('create_invite')
  })

  it('refuses a malformed code from the backend', async () => {
    client.rpc.mockResolvedValue(
      ok([
        { invite_id: INVITE, invite_code: 'abc', invite_expires_at: EXPIRES },
      ]),
    )
    await expect(invitesRepo.create()).rejects.toEqual(new DataError('unknown'))
  })

  it('maps "not an owner"', async () => {
    client.rpc.mockResolvedValue(fail('42501', 'not_household_owner'))
    await expect(invitesRepo.create()).rejects.toEqual(
      new DataError('not_allowed'),
    )
  })
})

describe('invitesRepo.revoke', () => {
  it('calls revoke_invite with the id', async () => {
    client.rpc.mockResolvedValue(ok(null))
    await invitesRepo.revoke(INVITE)
    expect(client.rpc).toHaveBeenCalledWith('revoke_invite', {
      p_invite_id: INVITE,
    })
  })

  it('maps an invite that no longer exists', async () => {
    client.rpc.mockResolvedValue(fail('P0002', 'invite_not_found'))
    await expect(invitesRepo.revoke(INVITE)).rejects.toEqual(
      new DataError('not_found'),
    )
  })
})
