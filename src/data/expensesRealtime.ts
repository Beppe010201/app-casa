// Realtime for the expenses: same rules as calendarRealtime.ts. Deletions
// arrive as bare ids (the screen ignores ids it does not know); every time
// the channel becomes "live" the screen reads the data again.

import { newId } from '@/lib/ids.ts'
import type { z } from '@/lib/zod.ts'
import {
  expenseBudgetRowSchema,
  expenseCategoryRowSchema,
  expenseRowSchema,
} from './expenseRows.ts'
import type { RealtimeStatus } from './shoppingRealtime.ts'
import { getSupabase } from './supabaseClient.ts'
import type { Expense, ExpenseBudget, ExpenseCategory } from './types.ts'

interface RowTypes {
  expenseCategories: ExpenseCategory
  expenses: Expense
  expenseBudgets: ExpenseBudget
}

export type ExpenseTable = keyof RowTypes

export type ExpenseChange = {
  [T in ExpenseTable]:
    | { table: T; kind: 'upsert'; row: RowTypes[T] }
    | { table: T; kind: 'delete'; id: string }
}[ExpenseTable]

export interface ExpenseRealtimeHandlers {
  onChange: (change: ExpenseChange) => void
  onStatus?: (status: RealtimeStatus) => void
}

const SOURCES: {
  table: ExpenseTable
  dbTable: string
  schema: z.ZodType<RowTypes[ExpenseTable]>
}[] = [
  {
    table: 'expenseCategories',
    dbTable: 'expense_categories',
    schema: expenseCategoryRowSchema,
  },
  { table: 'expenses', dbTable: 'expenses', schema: expenseRowSchema },
  {
    table: 'expenseBudgets',
    dbTable: 'expense_budgets',
    schema: expenseBudgetRowSchema,
  },
]

interface ChangePayload {
  eventType: string
  new: Record<string, unknown>
  old: Record<string, unknown>
}

/** Turns one realtime event into a change for the screen, or null to ignore it. */
export function toExpenseChange(
  table: ExpenseTable,
  schema: z.ZodType<RowTypes[ExpenseTable]>,
  householdId: string,
  payload: ChangePayload,
): ExpenseChange | null {
  if (payload.eventType === 'DELETE') {
    const id = payload.old?.id
    return typeof id === 'string'
      ? ({ table, kind: 'delete', id } as ExpenseChange)
      : null
  }
  if (payload.eventType !== 'INSERT' && payload.eventType !== 'UPDATE') {
    return null
  }
  if (payload.new?.household_id !== householdId) return null
  const parsed = schema.safeParse(payload.new)
  return parsed.success
    ? ({ table, kind: 'upsert', row: parsed.data } as ExpenseChange)
    : null
}

/** The sources, for the tests. */
export function expenseSources() {
  return SOURCES
}

/** Starts listening; the returned function stops. */
function subscribe(
  householdId: string,
  handlers: ExpenseRealtimeHandlers,
): () => void {
  const supabase = getSupabase()
  let stopped = false
  let channel = supabase.channel(`expenses-${newId()}`)

  for (const source of SOURCES) {
    const deliver = (payload: ChangePayload) => {
      if (stopped) return
      const change = toExpenseChange(
        source.table,
        source.schema,
        householdId,
        payload,
      )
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

export const expensesRealtime = { subscribe }
