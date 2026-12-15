import { newId } from '@/lib/ids.ts'
import { z } from '@/lib/zod.ts'
import { DataError, fromDatabaseError } from './errors.ts'
import { parseRow } from './rows.ts'
import { ITEM_COLUMNS, itemRowSchema } from './shoppingRows.ts'
import { getSupabase } from './supabaseClient.ts'
import type { ListItem } from './types.ts'

export interface ItemFields {
  name: string
  quantity: number | null
  unit: string | null
  categoryId: string | null
  note: string | null
  /** Values of the list's custom fields. Left out = unchanged (or none). */
  customFields?: Record<string, unknown>
}

export interface NewItem extends ItemFields {
  householdId: string
  listId: string
  /** Chosen by the app when the item may be sent again (offline queue). */
  id?: string
}

export type ItemChanges = Partial<ItemFields>

/** Column names of the database for the fields the app may change. */
function toColumns(changes: ItemChanges): Record<string, unknown> {
  const columns: Record<string, unknown> = {}
  if (changes.name !== undefined) columns.name = changes.name
  if (changes.quantity !== undefined) columns.quantity = changes.quantity
  if (changes.unit !== undefined) columns.unit = changes.unit
  if (changes.categoryId !== undefined) columns.category_id = changes.categoryId
  if (changes.note !== undefined) columns.note = changes.note
  if (changes.customFields !== undefined)
    columns.custom_fields = changes.customFields
  return columns
}

function insertRow(item: NewItem) {
  return {
    id: item.id ?? newId(),
    household_id: item.householdId,
    list_id: item.listId,
    ...toColumns(item),
  }
}

/** Items of one list (the screen sorts and groups them). */
async function listByList(listId: string): Promise<ListItem[]> {
  const { data, error } = await getSupabase()
    .from('list_items')
    .select(ITEM_COLUMNS)
    .eq('list_id', listId)
    .order('created_at')
  if (error) throw fromDatabaseError(error)
  return parseRow(z.array(itemRowSchema), data)
}

/** Items of several lists at once (copy on the device for offline use). */
async function listByLists(listIds: readonly string[]): Promise<ListItem[]> {
  if (listIds.length === 0) return []
  const { data, error } = await getSupabase()
    .from('list_items')
    .select(ITEM_COLUMNS)
    .in('list_id', [...listIds])
    .order('created_at')
  if (error) throw fromDatabaseError(error)
  return parseRow(z.array(itemRowSchema), data)
}

/** The database also links the item to the catalog (productId). */
async function add(item: NewItem): Promise<ListItem> {
  const { data, error } = await getSupabase()
    .from('list_items')
    .insert(insertRow(item))
    .select(ITEM_COLUMNS)
    .single()
  if (error) throw fromDatabaseError(error)
  return parseRow(itemRowSchema, data)
}

/** Several items at once (new list from a template): all or nothing. */
async function addMany(items: readonly NewItem[]): Promise<ListItem[]> {
  if (items.length === 0) return []
  const { data, error } = await getSupabase()
    .from('list_items')
    .insert(items.map(insertRow))
    .select(ITEM_COLUMNS)
  if (error) throw fromDatabaseError(error)
  return parseRow(z.array(itemRowSchema), data)
}

async function update(id: string, changes: ItemChanges): Promise<ListItem> {
  const { data, error } = await getSupabase()
    .from('list_items')
    .update(toColumns(changes))
    .eq('id', id)
    .select(ITEM_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(itemRowSchema, data)
}

/** Who and when are written by the database. */
async function setChecked(id: string, checked: boolean): Promise<ListItem> {
  const { data, error } = await getSupabase()
    .from('list_items')
    .update({ checked })
    .eq('id', id)
    .select(ITEM_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(itemRowSchema, data)
}

async function remove(id: string): Promise<void> {
  const { error } = await getSupabase().from('list_items').delete().eq('id', id)
  if (error) throw fromDatabaseError(error)
}

/**
 * "Togli i presi": deletes exactly the items the person saw as checked, and only
 * if they are still checked. An item checked a moment ago on another phone, or
 * unchecked meanwhile, stays.
 */
async function removeChecked(
  listId: string,
  ids: readonly string[],
): Promise<void> {
  if (ids.length === 0) return
  const { error } = await getSupabase()
    .from('list_items')
    .delete()
    .eq('list_id', listId)
    .eq('checked', true)
    .in('id', [...ids])
  if (error) throw fromDatabaseError(error)
}

export const listItemsRepo = {
  listByList,
  listByLists,
  add,
  addMany,
  update,
  setChecked,
  remove,
  removeChecked,
}
