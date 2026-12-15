// Realtime: changes made on another device arrive here (like a PLC that receives
// a status word from another station instead of polling it).
//
// One channel per house, listening to the four published tables. Additions and
// changes are filtered by house and checked with the same Zod schemas as the
// queries. Deletions cannot be filtered (Supabase sends only the id): the screen
// ignores ids it does not know (docs/DECISIONI.md).
//
// Events missed while offline are not sent again: every time the channel becomes
// "live" (also after a reconnection) the screen must read the data again.

import { newId } from '@/lib/ids.ts'
import type { z } from '@/lib/zod.ts'
import { fieldRowSchema } from './projectRows.ts'
import {
  categoryRowSchema,
  itemRowSchema,
  listRowSchema,
  productRowSchema,
} from './shoppingRows.ts'
import { getSupabase } from './supabaseClient.ts'
import type {
  FieldDefinition,
  ListItem,
  Product,
  ShoppingCategory,
  ShoppingList,
} from './types.ts'

interface RowTypes {
  categories: ShoppingCategory
  lists: ShoppingList
  items: ListItem
  products: Product
  /** All custom fields (the Spesa uses those of the lists). */
  fields: FieldDefinition
}

export type ShoppingTable = keyof RowTypes

export type ShoppingChange = {
  [T in ShoppingTable]:
    | { table: T; kind: 'upsert'; row: RowTypes[T] }
    | { table: T; kind: 'delete'; id: string }
}[ShoppingTable]

/** live: changes arrive; offline: they do not (the channel retries by itself). */
export type RealtimeStatus = 'live' | 'offline'

export interface ShoppingRealtimeHandlers {
  onChange: (change: ShoppingChange) => void
  onStatus?: (status: RealtimeStatus) => void
}

const SOURCES: {
  table: ShoppingTable
  dbTable: string
  schema: z.ZodType<RowTypes[ShoppingTable]>
}[] = [
  {
    table: 'categories',
    dbTable: 'shopping_categories',
    schema: categoryRowSchema,
  },
  { table: 'lists', dbTable: 'lists', schema: listRowSchema },
  { table: 'items', dbTable: 'list_items', schema: itemRowSchema },
  { table: 'products', dbTable: 'products', schema: productRowSchema },
  { table: 'fields', dbTable: 'field_definitions', schema: fieldRowSchema },
]

interface ChangePayload {
  eventType: string
  new: Record<string, unknown>
  old: Record<string, unknown>
}

/** Turns one realtime event into a change for the screen, or null to ignore it. */
export function toChange(
  table: ShoppingTable,
  schema: z.ZodType<RowTypes[ShoppingTable]>,
  householdId: string,
  payload: ChangePayload,
): ShoppingChange | null {
  if (payload.eventType === 'DELETE') {
    const id = payload.old?.id
    return typeof id === 'string'
      ? ({ table, kind: 'delete', id } as ShoppingChange)
      : null
  }
  if (payload.eventType !== 'INSERT' && payload.eventType !== 'UPDATE') {
    return null
  }
  // Already filtered by the server: checked again, it costs nothing
  if (payload.new?.household_id !== householdId) return null
  const parsed = schema.safeParse(payload.new)
  return parsed.success
    ? ({ table, kind: 'upsert', row: parsed.data } as ShoppingChange)
    : null
}

/** Starts listening; the returned function stops. */
function subscribe(
  householdId: string,
  handlers: ShoppingRealtimeHandlers,
): () => void {
  const supabase = getSupabase()
  let stopped = false
  // A unique name: two screens open at once get two separate channels
  let channel = supabase.channel(`shopping-${newId()}`)

  for (const source of SOURCES) {
    const deliver = (payload: ChangePayload) => {
      if (stopped) return
      const change = toChange(source.table, source.schema, householdId, payload)
      if (change) handlers.onChange(change)
    }
    const base = { schema: 'public', table: source.dbTable }
    const filter = `household_id=eq.${householdId}`
    channel = channel
      .on('postgres_changes', { ...base, event: 'INSERT', filter }, deliver)
      .on('postgres_changes', { ...base, event: 'UPDATE', filter }, deliver)
      .on('postgres_changes', { ...base, event: 'DELETE' }, deliver)
  }

  channel.subscribe((status) => {
    if (stopped) return
    handlers.onStatus?.(status === 'SUBSCRIBED' ? 'live' : 'offline')
  })

  return () => {
    stopped = true
    void supabase.removeChannel(channel)
  }
}

export const shoppingRealtime = { subscribe }
