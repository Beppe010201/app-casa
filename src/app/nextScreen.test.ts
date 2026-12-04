import { describe, expect, it } from 'vitest'
import type { HouseholdWithMembers, Profile } from '@/data/types.ts'
import { nextScreen } from './nextScreen.ts'

const user = { id: 'u1', email: 'prova1@example.com' }
const named: Profile = {
  userId: 'u1',
  displayName: 'Uno',
  timezone: 'Europe/Rome',
}
const house: HouseholdWithMembers = {
  household: { id: 'h1', name: 'Casa prova' },
  members: [{ userId: 'u1', role: 'owner', displayName: 'Uno' }],
}

describe('nextScreen', () => {
  it.each([
    [
      'session still loading',
      { user: undefined, profile: undefined, household: undefined },
      'loading',
    ],
    [
      'signed out',
      { user: null, profile: undefined, household: undefined },
      'signedOut',
    ],
    [
      'profile loading',
      { user, profile: undefined, household: undefined },
      'loading',
    ],
    [
      'previous account data',
      { user, profile: { ...named, userId: 'u2' }, household: house },
      'loading',
    ],
    [
      'no name yet',
      { user, profile: { ...named, displayName: null }, household: null },
      'chooseName',
    ],
    [
      'household loading',
      { user, profile: named, household: undefined },
      'loading',
    ],
    [
      'no house yet',
      { user, profile: named, household: null },
      'createHousehold',
    ],
    ['ready', { user, profile: named, household: house }, 'home'],
  ] as const)('%s -> %s', (_label, snapshot, expected) => {
    expect(nextScreen(snapshot)).toBe(expected)
  })
})
