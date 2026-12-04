import { useCallback, useEffect, useState } from 'react'
import { authRepo } from '@/data/authRepo.ts'
import { householdRepo } from '@/data/householdRepo.ts'
import { profileRepo } from '@/data/profileRepo.ts'
import type { AuthUser, HouseholdWithMembers, Profile } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { nextScreen } from './nextScreen.ts'

interface LoadedData {
  profile: Profile
  household: HouseholdWithMembers | null
}

function sameUser(a: AuthUser | null | undefined, b: AuthUser | null) {
  return !!a && !!b && a.id === b.id && a.email === b.email
}

/** Signed-in user, their profile and house, and the screen to show. */
export function useAppState() {
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined)
  // Data and errors are tagged with their user: after a sign-out or an
  // account switch the old ones are simply ignored, never shown
  const [data, setData] = useState<LoadedData>()
  const [loadError, setLoadError] = useState<{
    userId: string
    message: string
  }>()
  const [version, setVersion] = useState(0)

  // Session: Supabase calls back at start-up and at every sign-in/out.
  // Token refreshes keep the same user object, so nothing reloads.
  useEffect(
    () =>
      authRepo.onAuthChange((next) =>
        setUser((previous) => (sameUser(previous, next) ? previous : next)),
      ),
    [],
  )

  const userId = user?.id
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    Promise.all([profileRepo.getMine(), householdRepo.getMine()]).then(
      ([profile, household]) => {
        if (cancelled) return
        setData({ profile, household })
        setLoadError(undefined)
      },
      (error: unknown) => {
        if (!cancelled) setLoadError({ userId, message: errorMessage(error) })
      },
    )
    return () => {
      cancelled = true
    }
  }, [userId, version])

  /** Reads profile and house again, after a change. */
  const reload = useCallback(() => {
    setLoadError(undefined)
    setVersion((value) => value + 1)
  }, [])

  // Only this user's data counts (nextScreen also checks the profile owner)
  const current = user && data?.profile.userId === user.id ? data : undefined
  const screen = nextScreen({
    user,
    profile: current?.profile,
    household: current?.household,
  })
  const error =
    user && loadError?.userId === user.id ? loadError.message : undefined

  return { user, data: current, screen, loadError: error, reload }
}
