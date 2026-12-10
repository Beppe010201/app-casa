import { z } from '@/lib/zod.ts'
import { fromDatabaseError } from './errors.ts'
import { parseRow, profileRowSchema } from './rows.ts'
import { requireCurrentUser } from './session.ts'
import { getSupabase } from './supabaseClient.ts'
import type { Profile } from './types.ts'

const PROFILE_COLUMNS = 'user_id, display_name, timezone'

async function getMine(): Promise<Profile> {
  const user = await requireCurrentUser()
  const { data, error } = await getSupabase()
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('user_id', user.id)
    .single()
  if (error) throw fromDatabaseError(error)
  return parseRow(profileRowSchema, data)
}

async function updateMine(changes: {
  displayName?: string
  timezone?: string
}): Promise<Profile> {
  const user = await requireCurrentUser()
  const { data, error } = await getSupabase()
    .from('profiles')
    .update({
      ...(changes.displayName !== undefined && {
        display_name: changes.displayName,
      }),
      ...(changes.timezone !== undefined && { timezone: changes.timezone }),
    })
    .eq('user_id', user.id)
    .select(PROFILE_COLUMNS)
    .single()
  if (error) throw fromDatabaseError(error)
  return parseRow(profileRowSchema, data)
}

// ---------------------------------------------------------------------------
// Preferences (profiles.preferences, one JSON object for all the settings of
// the account): only the known keys are read, the others are kept as they are.
// ---------------------------------------------------------------------------

const preferencesSchema = z.looseObject({
  hiddenCalendars: z.array(z.uuid()).max(500).optional(),
})

type StoredPreferences = z.infer<typeof preferencesSchema>

async function readPreferences(userId: string): Promise<StoredPreferences> {
  const { data, error } = await getSupabase()
    .from('profiles')
    .select('preferences')
    .eq('user_id', userId)
    .single()
  if (error) throw fromDatabaseError(error)
  const parsed = z.object({ preferences: z.unknown() }).safeParse(data)
  const prefs = preferencesSchema.safeParse(
    parsed.success ? parsed.data.preferences : {},
  )
  // Damaged preferences must not block the app: they start again empty
  return prefs.success ? prefs.data : {}
}

/** Calendars hidden by the filter (same on every device of the account). */
async function getHiddenCalendars(): Promise<string[]> {
  const user = await requireCurrentUser()
  return (await readPreferences(user.id)).hiddenCalendars ?? []
}

async function setHiddenCalendars(ids: readonly string[]): Promise<void> {
  const user = await requireCurrentUser()
  const current = await readPreferences(user.id)
  const { error } = await getSupabase()
    .from('profiles')
    .update({ preferences: { ...current, hiddenCalendars: [...new Set(ids)] } })
    .eq('user_id', user.id)
  if (error) throw fromDatabaseError(error)
}

export const profileRepo = {
  getMine,
  updateMine,
  getHiddenCalendars,
  setHiddenCalendars,
}
