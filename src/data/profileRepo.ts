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

export const profileRepo = { getMine, updateMine }
