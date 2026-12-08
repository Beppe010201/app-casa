// Catalog of the products already used. The database fills it by itself when an
// item is added; the app reads it for suggestions and lets people fix or forget
// a product (page "Prodotti frequenti").

import { z } from '@/lib/zod.ts'
import { DataError, fromDatabaseError } from './errors.ts'
import { parseRow } from './rows.ts'
import { PRODUCT_COLUMNS, productRowSchema } from './shoppingRows.ts'
import { getSupabase } from './supabaseClient.ts'
import type { Product } from './types.ts'

export type ProductChanges = Partial<
  Pick<Product, 'name' | 'categoryId' | 'defaultQuantity' | 'defaultUnit'>
>

/** The whole catalog, most used first. */
async function listAll(householdId: string): Promise<Product[]> {
  const { data, error } = await getSupabase()
    .from('products')
    .select(PRODUCT_COLUMNS)
    .eq('household_id', householdId)
    .order('use_count', { ascending: false })
    .order('name')
  if (error) throw fromDatabaseError(error)
  return parseRow(z.array(productRowSchema), data)
}

async function update(id: string, changes: ProductChanges): Promise<Product> {
  const columns: Record<string, unknown> = {}
  if (changes.name !== undefined) columns.name = changes.name
  if (changes.categoryId !== undefined) columns.category_id = changes.categoryId
  if (changes.defaultQuantity !== undefined)
    columns.default_quantity = changes.defaultQuantity
  if (changes.defaultUnit !== undefined)
    columns.default_unit = changes.defaultUnit
  const { data, error } = await getSupabase()
    .from('products')
    .update(columns)
    .eq('id', id)
    .select(PRODUCT_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(productRowSchema, data)
}

/** "Dimentica": no more suggestions; the items already in the lists stay. */
async function remove(id: string): Promise<void> {
  const { error } = await getSupabase().from('products').delete().eq('id', id)
  if (error) throw fromDatabaseError(error)
}

export const productsRepo = { listAll, update, remove }
