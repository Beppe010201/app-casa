import { newId } from '@/lib/ids.ts'
import { z } from '@/lib/zod.ts'
import { WASTE_TYPE_COLUMNS, wasteTypeRowSchema } from './calendarRows.ts'
import { DataError, fromDatabaseError } from './errors.ts'
import { parseRow } from './rows.ts'
import { getSupabase } from './supabaseClient.ts'
import type { WasteType } from './types.ts'

export interface WasteTypeFields {
  name: string
  icon: string
  color: string
  instructions: string | null
}

export interface NewWasteType extends WasteTypeFields {
  householdId: string
  position: number
}

export type WasteTypeChanges = Partial<WasteTypeFields>

function toColumns(changes: WasteTypeChanges): Record<string, unknown> {
  const columns: Record<string, unknown> = {}
  if (changes.name !== undefined) columns.name = changes.name
  if (changes.icon !== undefined) columns.icon = changes.icon
  if (changes.color !== undefined) columns.color = changes.color
  if (changes.instructions !== undefined)
    columns.instructions = changes.instructions
  return columns
}

/** The waste types of the household, in order. */
async function listAll(householdId: string): Promise<WasteType[]> {
  const { data, error } = await getSupabase()
    .from('waste_types')
    .select(WASTE_TYPE_COLUMNS)
    .eq('household_id', householdId)
    .order('position')
    .order('name')
  if (error) throw fromDatabaseError(error)
  return parseRow(z.array(wasteTypeRowSchema), data)
}

async function create(input: NewWasteType): Promise<WasteType> {
  const { data, error } = await getSupabase()
    .from('waste_types')
    .insert({
      id: newId(),
      household_id: input.householdId,
      position: input.position,
      ...toColumns(input),
    })
    .select(WASTE_TYPE_COLUMNS)
    .single()
  if (error) throw fromDatabaseError(error)
  return parseRow(wasteTypeRowSchema, data)
}

/** A new name or color reaches its collections through the database. */
async function update(
  id: string,
  changes: WasteTypeChanges,
): Promise<WasteType> {
  const { data, error } = await getSupabase()
    .from('waste_types')
    .update(toColumns(changes))
    .eq('id', id)
    .select(WASTE_TYPE_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(wasteTypeRowSchema, data)
}

/** New order (↑ ↓): only the types whose position changes. */
async function setPositions(
  entries: readonly { id: string; position: number }[],
): Promise<void> {
  const supabase = getSupabase()
  const results = await Promise.all(
    entries.map((entry) =>
      supabase
        .from('waste_types')
        .update({ position: entry.position })
        .eq('id', entry.id),
    ),
  )
  const failed = results.find((result) => result.error)
  if (failed?.error) throw fromDatabaseError(failed.error)
}

/** Deletes the type with all its collection rules. */
async function remove(id: string): Promise<void> {
  const { error } = await getSupabase()
    .from('waste_types')
    .delete()
    .eq('id', id)
  if (error) throw fromDatabaseError(error)
}

export const wasteTypesRepo = { listAll, create, update, setPositions, remove }
