// State of the Spese section, as a pure function (same input events, same
// result; easy to test without a screen), like calendarState.ts.

import type { ExpenseChange } from '@/data/expensesRealtime.ts'
import type { RealtimeStatus } from '@/data/shoppingRealtime.ts'
import type { Expense, ExpenseBudget, ExpenseCategory } from '@/data/types.ts'
import { budgetAlerts, summarizeMonth } from '@/lib/expenses/summary.ts'
import { applyRowChange, mergeSnapshot } from '@/lib/shopping/sync.ts'

export interface ExpenseData {
  expenseCategories: ExpenseCategory[]
  expenses: Expense[]
  expenseBudgets: ExpenseBudget[]
}

type Tables = keyof ExpenseData

export type ExpenseState = {
  /** null until the first read. */
  [T in Tables]: ExpenseData[T] | null
} & {
  realtime: 'connecting' | RealtimeStatus
  loadError: string | null
}

export const initialExpenseState: ExpenseState = {
  expenseCategories: null,
  expenses: null,
  expenseBudgets: null,
  realtime: 'connecting',
  loadError: null,
}

export type ExpenseAction =
  | ({ type: 'loaded' } & ExpenseData)
  | { type: 'loadFailed'; message: string }
  | { type: 'realtime'; status: RealtimeStatus }
  /** From another device, or the answer of our own save. */
  | { type: 'change'; change: ExpenseChange }

export function expenseReducer(
  state: ExpenseState,
  action: ExpenseAction,
): ExpenseState {
  switch (action.type) {
    case 'loaded':
      return {
        ...state,
        expenseCategories: mergeSnapshot(
          state.expenseCategories,
          action.expenseCategories,
        ),
        expenses: mergeSnapshot(state.expenses, action.expenses),
        expenseBudgets: mergeSnapshot(
          state.expenseBudgets,
          action.expenseBudgets,
        ),
        loadError: null,
      }
    case 'loadFailed':
      return { ...state, loadError: action.message }
    case 'realtime':
      return { ...state, realtime: action.status }
    case 'change': {
      const rows = state[action.change.table]
      if (rows === null) return state
      // Same rule for every table: an older version never replaces a newer one
      return {
        ...state,
        [action.change.table]: applyRowChange(
          rows as { id: string; updatedAt: string }[],
          action.change as Parameters<typeof applyRowChange>[1],
        ),
      }
    }
  }
}

/** True once everything needed by the pages has been read. */
export function isExpensesReady(
  state: ExpenseState,
): state is ExpenseState & ExpenseData {
  return (
    state.expenseCategories !== null &&
    state.expenses !== null &&
    state.expenseBudgets !== null
  )
}

/** True when a category is near its budget, or over it, in the current month. */
export function hasBudgetAlert(state: ExpenseState, month: string): boolean {
  if (!isExpensesReady(state)) return false
  return (
    budgetAlerts(
      summarizeMonth(
        month,
        state.expenses,
        state.expenseCategories,
        state.expenseBudgets,
      ),
    ).length > 0
  )
}
