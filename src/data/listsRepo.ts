import { newId } from '@/lib/ids.ts'
import { z } from '@/lib/zod.ts'
import { DataError, fromDatabaseError } from './errors.ts'
import { parseRow } from './rows.ts'
import { LIST_COLUMNS, listRowSchema } from './shoppingRows.ts'
import { getSupabase } from './supabaseClient.ts'
import type { ListKind, ShoppingList } from './types.ts'

export interface NewList {
  householdId: string
  name: string
  kind?: ListKind
  templateId?: string | null
  position: number
  /** Chosen by the app when the list may be sent again (offline queue). */
  id?: string
}

export type ListChanges = Partial<Pick<ShoppingList, 'name' | 'archived'>>

/** All lists of the house, archived ones included (the screen filters them). */
async function listAll(householdId: string): Promise<ShoppingList[]> {
  const { data, error } = await getSupabase()
    .from('lists')
    .select(LIST_COLUMNS)
    .eq('household_id', householdId)
    .order('position')
    .order('created_at')
  if (error) throw fromDatabaseError(error)
  return parseRow(z.array(listRowSchema), data)
}

async function create(input: NewList): Promise<ShoppingList> {
  const { data, error } = await getSupabase()
    .from('lists')
    .insert({
      id: input.id ?? newId(),
      household_id: input.householdId,
      name: input.name,
      kind: input.kind ?? 'shopping',
      template_id: input.templateId ?? null,
      position: input.position,
    })
    .select(LIST_COLUMNS)
    .single()
  if (error) throw fromDatabaseError(error)
  return parseRow(listRowSchema, data)
}

async function update(id: string, changes: ListChanges): Promise<ShoppingList> {
  const { data, error } = await getSupabase()
    .from('lists')
    .update(changes)
    .eq('id', id)
    .select(LIST_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(listRowSchema, data)
}

/**
 * Links the list to a template ("Salva come modello"), or unlinks it (null).
 * The database accepts only a template of the same house.
 */
async function linkTemplate(
  id: string,
  templateId: string | null,
): Promise<ShoppingList> {
  const { data, error } = await getSupabase()
    .from('lists')
    .update({ template_id: templateId })
    .eq('id', id)
    .select(LIST_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(listRowSchema, data)
}

async function setPositions(
  entries: readonly { id: string; position: number }[],
): Promise<void> {
  const supabase = getSupabase()
  const results = await Promise.all(
    entries.map((entry) =>
      supabase
        .from('lists')
        .update({ position: entry.position })
        .eq('id', entry.id),
    ),
  )
  const failed = results.find((result) => result.error)
  if (failed?.error) throw fromDatabaseError(failed.error)
}

/** Deletes the list with all its items (the catalog stays). */
async function remove(id: string): Promise<void> {
  const { error } = await getSupabase().from('lists').delete().eq('id', id)
  if (error) throw fromDatabaseError(error)
}

export const listsRepo = {
  listAll,
  create,
  update,
  linkTemplate,
  setPositions,
  remove,
}
