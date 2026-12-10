import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from './errors.ts'
import { profileRepo } from './profileRepo.ts'
import {
  fail,
  fakeQueries,
  ok,
  stepArgs,
  type QueryCall,
  type QueryResult,
} from './testing/fakeSupabase.ts'

const ME = '11111111-1111-4111-8111-111111111111'
const ROW = { user_id: ME, display_name: 'Uno', timezone: 'Europe/Rome' }

const client = vi.hoisted(() => ({
  from: undefined as unknown,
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
  answer = () => ok(ROW)
  const fake = fakeQueries((call) => answer(call))
  client.from = fake.from
  calls = fake.calls
})

describe('profileRepo', () => {
  it('reads the profile of the signed-in user only', async () => {
    expect(await profileRepo.getMine()).toEqual({
      userId: ME,
      displayName: 'Uno',
      timezone: 'Europe/Rome',
    })
    expect(stepArgs(calls[0]!, 'eq')).toEqual(['user_id', ME])
  })

  it('sends only the changed name, without touching the time zone', async () => {
    await profileRepo.updateMine({ displayName: 'Nuovo' })
    expect(stepArgs(calls[0]!, 'update')).toEqual([{ display_name: 'Nuovo' }])
    expect(stepArgs(calls[0]!, 'eq')).toEqual(['user_id', ME])
  })

  it('sends only the changed time zone', async () => {
    await profileRepo.updateMine({ timezone: 'Europe/London' })
    expect(stepArgs(calls[0]!, 'update')).toEqual([
      { timezone: 'Europe/London' },
    ])
  })

  it('maps a time zone refused by the database', async () => {
    answer = () => fail('22023', 'invalid_timezone')
    await expect(
      profileRepo.updateMine({ timezone: 'Europe/Roma' }),
    ).rejects.toEqual(new DataError('invalid_request'))
  })
})

describe('profileRepo: calendar filter in the preferences', () => {
  const CAL = '22222222-2222-4222-8222-222222222222'

  it('reads the hidden calendars, none when never set', async () => {
    answer = () => ok({ preferences: { hiddenCalendars: [CAL] } })
    expect(await profileRepo.getHiddenCalendars()).toEqual([CAL])
    answer = () => ok({ preferences: {} })
    expect(await profileRepo.getHiddenCalendars()).toEqual([])
  })

  it('damaged preferences do not block the app', async () => {
    answer = () => ok({ preferences: { hiddenCalendars: 'tutti' } })
    expect(await profileRepo.getHiddenCalendars()).toEqual([])
  })

  it('saves the filter keeping the other preferences', async () => {
    answer = (call) =>
      stepArgs(call, 'update')
        ? ok(null)
        : ok({ preferences: { theme: 'dark', hiddenCalendars: [] } })
    await profileRepo.setHiddenCalendars([CAL, CAL])
    expect(stepArgs(calls[1]!, 'update')).toEqual([
      { preferences: { theme: 'dark', hiddenCalendars: [CAL] } },
    ])
    expect(stepArgs(calls[1]!, 'eq')).toEqual(['user_id', ME])
  })
})
