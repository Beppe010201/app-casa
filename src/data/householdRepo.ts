import { z } from '@/lib/zod.ts'
import { DataError, fromDatabaseError } from './errors.ts'
import {
  householdRowSchema,
  memberNameRowSchema,
  membershipRowSchema,
  parseRow,
} from './rows.ts'
import { requireCurrentUser } from './session.ts'
import { getSupabase } from './supabaseClient.ts'
import type { Household, HouseholdWithMembers } from './types.ts'

/** The signed-in person's house with its members, or null if they have none yet. */
async function getMine(): Promise<HouseholdWithMembers | null> {
  const user = await requireCurrentUser()
  const supabase = getSupabase()

  const mine = await supabase
    .from('household_members')
    .select('household_id, user_id, role')
    .eq('user_id', user.id)
    .maybeSingle()
  if (mine.error) throw fromDatabaseError(mine.error)
  if (mine.data === null) return null
  const { householdId } = parseRow(membershipRowSchema, mine.data)

  const [house, members] = await Promise.all([
    supabase
      .from('households')
      .select('id, name')
      .eq('id', householdId)
      .single(),
    supabase
      .from('household_members')
      .select('household_id, user_id, role')
      .eq('household_id', householdId)
      .order('created_at'),
  ])
  if (house.error) throw fromDatabaseError(house.error)
  if (members.error) throw fromDatabaseError(members.error)
  const memberships = parseRow(z.array(membershipRowSchema), members.data)

  // profiles and household_members are linked only through auth.users: two reads
  const names = await supabase
    .from('profiles')
    .select('user_id, display_name')
    .in(
      'user_id',
      memberships.map((member) => member.userId),
    )
  if (names.error) throw fromDatabaseError(names.error)
  const nameById = new Map(
    parseRow(z.array(memberNameRowSchema), names.data).map((row) => [
      row.userId,
      row.displayName,
    ]),
  )

  return {
    household: parseRow(householdRowSchema, house.data),
    members: memberships.map((member) => ({
      userId: member.userId,
      role: member.role,
      displayName: nameById.get(member.userId) ?? null,
    })),
  }
}

/** Creates a house with the signed-in person as owner; returns its id. */
async function create(name: string): Promise<string> {
  const { data, error } = await getSupabase().rpc('create_household', {
    p_name: name,
  })
  if (error) throw fromDatabaseError(error)
  return parseRow(z.uuid(), data)
}

/** Only an owner can rename: for anyone else no row is changed. */
async function rename(id: string, name: string): Promise<Household> {
  const { data, error } = await getSupabase()
    .from('households')
    .update({ name })
    .eq('id', id)
    .select('id, name')
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_allowed')
  return parseRow(householdRowSchema, data)
}

export const householdRepo = { getMine, create, rename }
