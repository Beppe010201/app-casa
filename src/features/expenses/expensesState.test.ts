import { describe, expect, it } from 'vitest'
import type { Expense } from '@/data/types.ts'
import {
  expenseReducer,
  initialExpenseState,
  isExpensesReady,
} from './expensesState.ts'

const T1 = '2027-03-01T10:00:00.000Z'
const T2 = '2027-03-01T11:00:00.000Z'

function expense(changes: Partial<Expense> = {}): Expense {
  return {
    id: 'e1',
    spentOn: '2027-03-01',
    amountCents: 1250,
    categoryId: null,
    paidBy: null,
    note: null,
    createdBy: null,
    createdAt: T1,
    updatedAt: T1,
    ...changes,
  }
}

describe('expenseReducer', () => {
  it('is ready after the first read; a failed read keeps the data', () => {
    expect(isExpensesReady(initialExpenseState)).toBe(false)
    const loaded = expenseReducer(initialExpenseState, {
      type: 'loaded',
      expenseCategories: [],
      expenses: [expense()],
      expenseBudgets: [],
    })
    expect(isExpensesReady(loaded)).toBe(true)
    const failed = expenseReducer(loaded, { type: 'loadFailed', message: 'No' })
    expect(failed.expenses).toEqual([expense()])
    expect(failed.loadError).toBe('No')
  })

  it('applies changes; an older version never replaces a newer one', () => {
    let state = expenseReducer(initialExpenseState, {
      type: 'loaded',
      expenseCategories: [],
      expenses: [expense()],
      expenseBudgets: [],
    })
    const newer = expense({ amountCents: 99, updatedAt: T2 })
    state = expenseReducer(state, {
      type: 'change',
      change: { table: 'expenses', kind: 'upsert', row: newer },
    })
    state = expenseReducer(state, {
      type: 'change',
      change: { table: 'expenses', kind: 'upsert', row: expense() },
    })
    expect(state.expenses).toEqual([newer])
    state = expenseReducer(state, {
      type: 'change',
      change: { table: 'expenses', kind: 'delete', id: 'e1' },
    })
    expect(state.expenses).toEqual([])
  })

  it('changes before the first read are ignored (the read brings them)', () => {
    const state = expenseReducer(initialExpenseState, {
      type: 'change',
      change: { table: 'expenses', kind: 'upsert', row: expense() },
    })
    expect(state.expenses).toBeNull()
  })
})
