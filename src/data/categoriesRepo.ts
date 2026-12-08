import { newId } from '@/lib/ids.ts'
import { z } from '@/lib/zod.ts'
import { DataError, fromDatabaseError } from './errors.ts'
import { parseRow } from './rows.ts'
import { CATEGORY_COLUMNS, categoryRowSchema } from './shoppingRows.ts'
import { getSupabase } from './supabaseClient.ts'
import type { ShoppingCategory } from './types.ts'

export interface NewCategory {
  householdId: string
  name: string
  icon: string
  color: string
  position: number
}

export type CategoryChanges = Partial<
  Pick<ShoppingCategory, 'name' | 'icon' | 'color'>
>

/** All categories of the house, in the chosen order. */
async function listAll(householdId: string): Promise<ShoppingCategory[]> {
  const { data, error } = await getSupabase()
    .from('shopping_categories')
    .select(CATEGORY_COLUMNS)
    .eq('household_id', householdId)
    .order('position')
    .order('name')
  if (error) throw fromDatabaseError(error)
  return parseRow(z.array(categoryRowSchema), data)
}

async function create(input: NewCategory): Promise<ShoppingCategory> {
  const { data, error } = await getSupabase()
    .from('shopping_categories')
    .insert({
      id: newId(),
      household_id: input.householdId,
      name: input.name,
      icon: input.icon,
      color: input.color,
      position: input.position,
    })
    .select(CATEGORY_COLUMNS)
    .single()
  if (error) throw fromDatabaseError(error)
  return parseRow(categoryRowSchema, data)
}

async function update(
  id: string,
  changes: CategoryChanges,
): Promise<ShoppingCategory> {
  const { data, error } = await getSupabase()
    .from('shopping_categories')
    .update(changes)
    .eq('id', id)
    .select(CATEGORY_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(categoryRowSchema, data)
}

/** New order (↑ ↓): only the categories whose position changes. */
async function setPositions(
  entries: readonly { id: string; position: number }[],
): Promise<void> {
  const supabase = getSupabase()
  const results = await Promise.all(
    entries.map((entry) =>
      supabase
        .from('shopping_categories')
        .update({ position: entry.position })
        .eq('id', entry.id),
    ),
  )
  const failed = results.find((result) => result.error)
  if (failed?.error) throw fromDatabaseError(failed.error)
}

/** Its items and products stay, without a category. */
async function remove(id: string): Promise<void> {
  const { error } = await getSupabase()
    .from('shopping_categories')
    .delete()
    .eq('id', id)
  if (error) throw fromDatabaseError(error)
}

export const categoriesRepo = { listAll, create, update, setPositions, remove }
