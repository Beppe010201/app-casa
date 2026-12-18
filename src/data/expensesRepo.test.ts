import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from './errors.ts'
import {
  expenseBudgetsRepo,
  expenseCategoriesRepo,
  expensesRepo,
} from './expensesRepo.ts'
import { expenseSources, toExpenseChange } from './expensesRealtime.ts'
import {
  fakeQueries,
  hasFilter,
  ok,
  stepArgs,
  type QueryCall,
  type QueryResult,
} from './testing/fakeSupabase.ts'

const HOUSE = '33333333-3333-4333-8333-333333333333'
const CAT = '44444444-4444-4444-8444-444444444444'
const NEW_ID = '77777777-7777-4777-8777-777777777777'
const ME = '11111111-1111-4111-8111-111111111111'
const T = '2026-12-18T10:00:00+00:00'

const client = vi.hoisted(() => ({ from: undefined as unknown }))
vi.mock('./supabaseClient.ts', () => ({ getSupabase: () => client }))
const mocks = vi.hoisted(() => ({ newId: vi.fn() }))
vi.mock('@/lib/ids.ts', () => ({ newId: mocks.newId }))

let answer: (call: QueryCall) => QueryResult
let calls: QueryCall[]

beforeEach(() => {
  vi.restoreAllMocks()
  mocks.newId.mockReturnValue(NEW_ID)
  const fake = fakeQueries((call) => answer(call))
  client.from = fake.from
  calls = fake.calls
})

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (error) {
    if (error instanceof DataError) return error.code
    throw error
  }
  throw new Error('expected a DataError')
}

const expenseRow = {
  id: NEW_ID,
  spent_on: '2027-03-31',
  amount_cents: 1250,
  category_id: CAT,
  paid_by: ME,
  note: 'Spesa grande',
  created_by: ME,
  created_at: T,
  updated_at: T,
}

const expense = {
  id: NEW_ID,
  spentOn: '2027-03-31',
  amountCents: 1250,
  categoryId: CAT,
  paidBy: ME,
  note: 'Spesa grande',
  createdBy: ME,
  createdAt: '2026-12-18T10:00:00.000Z',
  updatedAt: '2026-12-18T10:00:00.000Z',
}

const budgetRow = {
  id: NEW_ID,
  category_id: CAT,
  valid_from: '2027-01-01',
  amount_cents: 40000,
  updated_at: T,
}

describe('expensesRepo', () => {
  it('reads the expenses of the house, newest day first', async () => {
    answer = () => ok([expenseRow])
    expect(await expensesRepo.listAll(HOUSE)).toEqual([expense])
    expect(calls[0]!.table).toBe('expenses')
    expect(hasFilter(calls[0]!, 'eq', 'household_id')).toBe(true)
    expect(stepArgs(calls[0]!, 'order')).toEqual([
      'spent_on',
      { ascending: false },
    ])
  })

  it('creates with an id chosen by the app; never the author', async () => {
    answer = () => ok(expenseRow)
    await expensesRepo.create(HOUSE, {
      spentOn: '2027-03-31',
      amountCents: 1250,
      categoryId: CAT,
      paidBy: ME,
      note: 'Spesa grande',
    })
    expect(stepArgs(calls[0]!, 'insert')).toEqual([
      {
        id: NEW_ID,
        household_id: HOUSE,
        spent_on: '2027-03-31',
        amount_cents: 1250,
        category_id: CAT,
        paid_by: ME,
        note: 'Spesa grande',
      },
    ])
  })

  it('updates only what changes', async () => {
    answer = () => ok(expenseRow)
    await expensesRepo.update(NEW_ID, { amountCents: 999, paidBy: null })
    expect(stepArgs(calls[0]!, 'update')).toEqual([
      { amount_cents: 999, paid_by: null },
    ])
  })

  it('an expense deleted meanwhile on the other device: not_found', async () => {
    answer = () => ok(null)
    expect(await codeOf(expensesRepo.update(NEW_ID, { note: null }))).toBe(
      'not_found',
    )
  })

  it('refuses rows that do not match', async () => {
    answer = () => ok([{ ...expenseRow, amount_cents: 12.5 }])
    await expect(expensesRepo.listAll(HOUSE)).rejects.toThrow()
  })
})

describe('expenseCategoriesRepo', () => {
  it('creates a category; two with the same name: already_exists', async () => {
    answer = () =>
      ok({
        id: NEW_ID,
        name: 'Casa',
        icon: '🏠',
        color: '#0d9488',
        position: 3,
        updated_at: T,
      })
    await expenseCategoriesRepo.create({
      householdId: HOUSE,
      name: 'Casa',
      icon: '🏠',
      color: '#0d9488',
      position: 3,
    })
    expect(calls[0]!.table).toBe('expense_categories')
    answer = () => ({ data: null, error: { code: '23505' } })
    expect(
      await codeOf(
        expenseCategoriesRepo.create({
          householdId: HOUSE,
          name: 'Casa',
          icon: '🏠',
          color: '#0d9488',
          position: 4,
        }),
      ),
    ).toBe('already_exists')
  })
})

describe('expenseBudgetsRepo.setFrom', () => {
  it('adds the row of the month', async () => {
    answer = () => ok(budgetRow)
    const saved = await expenseBudgetsRepo.setFrom(
      HOUSE,
      CAT,
      '2027-01-01',
      40000,
    )
    expect(saved.amountCents).toBe(40000)
    expect(calls).toHaveLength(1)
    expect(stepArgs(calls[0]!, 'insert')).toEqual([
      {
        id: NEW_ID,
        household_id: HOUSE,
        category_id: CAT,
        valid_from: '2027-01-01',
        amount_cents: 40000,
      },
    ])
  })

  it('the month has a row already: only its amount changes', async () => {
    answer = (call) =>
      stepArgs(call, 'insert')
        ? { data: null, error: { code: '23505' } }
        : ok({ ...budgetRow, amount_cents: null })
    const saved = await expenseBudgetsRepo.setFrom(
      HOUSE,
      CAT,
      '2027-01-01',
      null,
    )
    expect(saved.amountCents).toBeNull()
    expect(stepArgs(calls[1]!, 'update')).toEqual([{ amount_cents: null }])
    expect(hasFilter(calls[1]!, 'eq', 'category_id')).toBe(true)
    expect(hasFilter(calls[1]!, 'eq', 'valid_from')).toBe(true)
  })

  it('other errors are not retried', async () => {
    answer = () => ({ data: null, error: { code: '42501' } })
    expect(
      await codeOf(expenseBudgetsRepo.setFrom(HOUSE, CAT, '2027-01-01', 1)),
    ).toBe('not_allowed')
    expect(calls).toHaveLength(1)
  })
})

describe('expensesRealtime', () => {
  const [, expensesSource] = expenseSources()

  it('turns events into changes; other houses and bad rows are ignored', () => {
    const { table, schema } = expensesSource!
    expect(
      toExpenseChange(table, schema, HOUSE, {
        eventType: 'INSERT',
        new: { ...expenseRow, household_id: HOUSE },
        old: {},
      }),
    ).toEqual({ table: 'expenses', kind: 'upsert', row: expense })
    expect(
      toExpenseChange(table, schema, HOUSE, {
        eventType: 'UPDATE',
        new: { ...expenseRow, household_id: 'other' },
        old: {},
      }),
    ).toBeNull()
    expect(
      toExpenseChange(table, schema, HOUSE, {
        eventType: 'UPDATE',
        new: { ...expenseRow, household_id: HOUSE, amount_cents: 'x' },
        old: {},
      }),
    ).toBeNull()
    expect(
      toExpenseChange(table, schema, HOUSE, {
        eventType: 'DELETE',
        new: {},
        old: { id: NEW_ID },
      }),
    ).toEqual({ table: 'expenses', kind: 'delete', id: NEW_ID })
  })

  it('listens to the three tables', () => {
    expect(expenseSources().map((source) => source.dbTable)).toEqual([
      'expense_categories',
      'expenses',
      'expense_budgets',
    ])
  })
})
