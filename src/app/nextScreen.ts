import type { AuthUser, HouseholdWithMembers, Profile } from '@/data/types.ts'

export type AppScreen =
  'loading' | 'signedOut' | 'chooseName' | 'createHousehold' | 'home'

export interface AppSnapshot {
  /** undefined while the session is being read. */
  user: AuthUser | null | undefined
  /** undefined while loading (or still showing the previous user's data). */
  profile: Profile | undefined
  /** undefined while loading; null when the person has no house yet. */
  household: HouseholdWithMembers | null | undefined
}

/** Which screen to show, like the steps of a sequence. */
export function nextScreen({
  user,
  profile,
  household,
}: AppSnapshot): AppScreen {
  if (user === undefined) return 'loading'
  if (user === null) return 'signedOut'
  // Data of another account (just switched): wait for the new one
  if (profile === undefined || profile.userId !== user.id) return 'loading'
  if (profile.displayName === null) return 'chooseName'
  if (household === undefined) return 'loading'
  if (household === null) return 'createHousehold'
  return 'home'
}
