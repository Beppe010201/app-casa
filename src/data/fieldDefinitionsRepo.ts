// Custom field definitions (field_definitions): of a calendar or of a list.
// Key, type and owner never change after creation (the values depend on
// them): only label, options, "required" and order.

import type { FieldOptions, FieldSpec } from '@/lib/fields/fields.ts'
import { newId } from '@/lib/ids.ts'
import { DataError, fromDatabaseError } from './errors.ts'
import { FIELD_COLUMNS, fieldRowSchema, parseSome } from './projectRows.ts'
import { parseRow } from './rows.ts'
import { getSupabase } from './supabaseClient.ts'
import type { FieldDefinition } from './types.ts'

/** Whose field it is. */
export type FieldOwner = { calendarId: string } | { listId: string }

export interface NewField {
  householdId: string
  owner: FieldOwner
  spec: FieldSpec
  position: number
}

export interface FieldChanges {
  label?: string
  options?: FieldOptions
  required?: boolean
  position?: number
}

function insertRow(input: NewField) {
  return {
    id: newId(),
    household_id: input.householdId,
    calendar_id: 'calendarId' in input.owner ? input.owner.calendarId : null,
    list_id: 'listId' in input.owner ? input.owner.listId : null,
    key: input.spec.key,
    label: input.spec.label,
    field_type: input.spec.type,
    options: input.spec.options,
    required: input.spec.required,
    position: input.position,
  }
}

/** All the fields the person can see: of calendars and of lists. */
async function listAll(householdId: string): Promise<FieldDefinition[]> {
  const { data, error } = await getSupabase()
    .from('field_definitions')
    .select(FIELD_COLUMNS)
    .eq('household_id', householdId)
    .order('position')
  if (error) throw fromDatabaseError(error)
  return parseSome(fieldRowSchema, data)
}

async function create(input: NewField): Promise<FieldDefinition> {
  const { data, error } = await getSupabase()
    .from('field_definitions')
    .insert(insertRow(input))
    .select(FIELD_COLUMNS)
    .single()
  if (error) throw fromDatabaseError(error)
  return parseRow(fieldRowSchema, data)
}

/** Several fields at once (from a template): all or nothing. */
async function createMany(
  inputs: readonly NewField[],
): Promise<FieldDefinition[]> {
  if (inputs.length === 0) return []
  const { data, error } = await getSupabase()
    .from('field_definitions')
    .insert(inputs.map(insertRow))
    .select(FIELD_COLUMNS)
  if (error) throw fromDatabaseError(error)
  return parseSome(fieldRowSchema, data)
}

async function update(
  id: string,
  changes: FieldChanges,
): Promise<FieldDefinition> {
  const { data, error } = await getSupabase()
    .from('field_definitions')
    .update(changes)
    .eq('id', id)
    .select(FIELD_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(fieldRowSchema, data)
}

/** New order (↑ ↓): only the fields whose position changes. */
async function setPositions(
  entries: readonly { id: string; position: number }[],
): Promise<void> {
  const supabase = getSupabase()
  const results = await Promise.all(
    entries.map((entry) =>
      supabase
        .from('field_definitions')
        .update({ position: entry.position })
        .eq('id', entry.id),
    ),
  )
  const failed = results.find((result) => result.error)
  if (failed?.error) throw fromDatabaseError(failed.error)
}

/** The values stay in the events or items, unseen, until they are saved again. */
async function remove(id: string): Promise<void> {
  const { error } = await getSupabase()
    .from('field_definitions')
    .delete()
    .eq('id', id)
  if (error) throw fromDatabaseError(error)
}

export const fieldDefinitionsRepo = {
  listAll,
  create,
  createMany,
  update,
  setPositions,
  remove,
}
