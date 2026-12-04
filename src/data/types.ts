// The app's own data types: plain objects, independent of the backend.
// Repositories in src/data/ convert backend rows into these.

export interface AuthUser {
  id: string
  email: string
}

export type Role = 'owner' | 'member'

export interface Profile {
  userId: string
  /** Null until the person chooses it at first sign-in. */
  displayName: string | null
  timezone: string
}

export interface Household {
  id: string
  name: string
}

export interface Member {
  userId: string
  role: Role
  displayName: string | null
}

export interface HouseholdWithMembers {
  household: Household
  members: Member[]
}

export interface OpenInvite {
  id: string
  expiresAt: Date
}

/** Only right after creation: the plain code is never readable again. */
export interface NewInvite extends OpenInvite {
  code: string
}

export interface RedeemInviteInput {
  code: string
  displayName: string
  email: string
  password: string
}
