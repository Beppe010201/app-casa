import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from './errors.ts'
import { householdRepo } from './householdRepo.ts'
import {
  fail,
  fakeQueries,
  hasFilter,
  ok,
  stepArgs,
  type QueryCall,
  type QueryResult,
} from './testing/fakeSupabase.ts'

const ME = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const HOUSE = '33333333-3333-4333-8333-333333333333'

const client = vi.hoisted(() => ({
  from: undefined as unknown,
  rpc: vi.fn(),
  auth: { getSession: vi.fn() },
}))

vi.mock('./supabaseClient.ts', () => ({ getSupabase: () => client }))

let answer: (call: QueryCall) => QueryResult
let calls: QueryCall[]

beforeEach(() => {
  vi.resetAllMocks()
  client.auth.getSession.mockResolvedValue({
    data: { session: { user: { id: ME, email: 'prova1@example.com' } } },
    error: null,
  })
  const fake = fakeQueries((call) => answer(call))
  client.from = fake.from
  calls = fake.calls
})

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (error) {
    if (error instanceof DataError) return error.code
    throw error
  }
  throw new Error('expected a DataError')
}

describe('householdRepo.getMine', () => {
  it('returns null when the person has no house', async () => {
    answer = () => ok(null)
    expect(await householdRepo.getMine()).toBeNull()
    expect(calls).toHaveLength(1)
    expect(hasFilter(calls[0]!, 'eq', 'user_id')).toBe(true)
  })

  it('joins members and names; a missing name is null, not an error', async () => {
    answer = (call) => {
      if (
        call.table === 'household_members' &&
        hasFilter(call, 'eq', 'user_id')
      ) {
        return ok({ household_id: HOUSE, user_id: ME, role: 'owner' })
      }
      if (call.table === 'households')
        return ok({ id: HOUSE, name: 'Casa prova' })
      if (call.table === 'household_members') {
        return ok([
          { household_id: HOUSE, user_id: ME, role: 'owner' },
          { household_id: HOUSE, user_id: OTHER, role: 'owner' },
        ])
      }
      // profiles: only my name is there
      return ok([{ user_id: ME, display_name: 'Uno' }])
    }

    expect(await householdRepo.getMine()).toEqual({
      household: { id: HOUSE, name: 'Casa prova' },
      members: [
        { userId: ME, role: 'owner', displayName: 'Uno' },
        { userId: OTHER, role: 'owner', displayName: null },
      ],
    })
    const names = calls.find((call) => call.table === 'profiles')!
    expect(stepArgs(names, 'select')).toEqual(['user_id, display_name'])
    expect(stepArgs(names, 'in')).toEqual(['user_id', [ME, OTHER]])
  })

  it('refuses unexpected data from the backend', async () => {
    answer = () => ok({ household_id: HOUSE, user_id: ME, role: 'admin' })
    expect(await codeOf(householdRepo.getMine())).toBe('unknown')
  })

  it('reports a network failure', async () => {
    answer = () => fail('', 'TypeError: Failed to fetch')
    expect(await codeOf(householdRepo.getMine())).toBe('network')
  })

  it('requires a signed-in user and then asks nothing', async () => {
    client.auth.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    })
    expect(await codeOf(householdRepo.getMine())).toBe('not_signed_in')
    expect(calls).toHaveLength(0)
  })
})

describe('householdRepo.create', () => {
  it('calls create_household and returns the new id', async () => {
    client.rpc.mockResolvedValue(ok(HOUSE))
    expect(await householdRepo.create('Casa')).toBe(HOUSE)
    expect(client.rpc).toHaveBeenCalledWith('create_household', {
      p_name: 'Casa',
    })
  })

  it('maps "already in a household"', async () => {
    client.rpc.mockResolvedValue(fail('P0001', 'already_in_household'))
    expect(await codeOf(householdRepo.create('Casa'))).toBe(
      'already_in_household',
    )
  })
})

describe('householdRepo.rename', () => {
  it('changes only the name of that house', async () => {
    answer = () => ok({ id: HOUSE, name: 'Nuovo nome' })
    expect(await householdRepo.rename(HOUSE, 'Nuovo nome')).toEqual({
      id: HOUSE,
      name: 'Nuovo nome',
    })
    expect(stepArgs(calls[0]!, 'update')).toEqual([{ name: 'Nuovo nome' }])
    expect(stepArgs(calls[0]!, 'eq')).toEqual(['id', HOUSE])
  })

  it('is "not allowed" when no row was changed (not an owner)', async () => {
    answer = () => ok(null)
    expect(await codeOf(householdRepo.rename(HOUSE, 'X'))).toBe('not_allowed')
  })
})
