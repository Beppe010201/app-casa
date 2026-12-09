import { useCallback, useEffect, useState } from 'react'
import { authRepo } from '@/data/authRepo.ts'
import { DataError } from '@/data/errors.ts'
import { householdRepo } from '@/data/householdRepo.ts'
import { localStore } from '@/data/local/localStore.ts'
import { profileRepo } from '@/data/profileRepo.ts'
import type { AuthUser, HouseholdWithMembers, Profile } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { nextScreen } from './nextScreen.ts'

interface LoadedData {
  profile: Profile
  household: HouseholdWithMembers | null
}

function isNetworkError(error: unknown) {
  return error instanceof DataError && error.code === 'network'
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
    const local = localStore.forUser(userId)

    async function load(id: string) {
      // First the local copy (opens the app without a connection), then the server
      const saved = await local.readSession().catch(() => null)
      if (cancelled) return
      // Only at start: after a change (reload) the data on screen is newer
      if (saved) {
        setData((shown) => (shown?.profile.userId === id ? shown : saved))
      }
      try {
        const [profile, household] = await Promise.all([
          profileRepo.getMine(),
          householdRepo.getMine(),
        ])
        if (cancelled) return
        setData({ profile, household })
        setLoadError(undefined)
        await local.saveSession({ profile, household }).catch(() => undefined)
      } catch (error) {
        // Without a connection the saved copy stays on screen, without errors
        if (cancelled) return
        if (!saved || !isNetworkError(error)) {
          setLoadError({ userId: id, message: errorMessage(error) })
        }
      }
    }

    void load(userId)
    return () => {
      cancelled = true
    }
  }, [userId, version])

  // Once per account: delete other accounts' copies, ask to keep this one
  useEffect(() => {
    if (userId) void localStore.prepare(userId).catch(() => undefined)
  }, [userId])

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
