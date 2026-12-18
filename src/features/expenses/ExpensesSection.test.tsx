// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useReducer } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Route } from '@/app/routes.ts'
import type { ExpenseChange } from '@/data/expensesRealtime.ts'
import type {
  Expense,
  ExpenseBudget,
  ExpenseCategory,
  Member,
} from '@/data/types.ts'
import {
  ExpenseCategoriesSettingsSection,
  ExpensesSection,
} from './ExpensesSection.tsx'
import { expenseReducer, initialExpenseState } from './expensesState.ts'
import type { Expenses } from './useExpenses.ts'

const nav = vi.hoisted(() => ({ navigate: vi.fn() }))
vi.mock('@/app/useRoute.ts', () => nav)

const repos = vi.hoisted(() => ({
  expensesRepo: {
    listAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  },
  expenseCategoriesRepo: {
    listAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    setPositions: vi.fn(),
    remove: vi.fn(),
  },
  expenseBudgetsRepo: { listAll: vi.fn(), setFrom: vi.fn() },
}))
vi.mock('@/data/expensesRepo.ts', () => repos)

const HOUSE = '33333333-3333-4333-8333-333333333333'
const ME = '11111111-1111-4111-8111-111111111111'
const YOU = '22222222-2222-4222-8222-222222222222'
const FOOD = '44444444-4444-4444-8444-444444444444'
const CAR = '45454545-4545-4545-8545-454545454545'
const T = '2027-03-10T10:00:00.000Z'

const members: Member[] = [
  { userId: ME, role: 'owner', displayName: 'Prova Uno' },
  { userId: YOU, role: 'owner', displayName: 'Prova Due' },
]

function category(changes: Partial<ExpenseCategory> = {}): ExpenseCategory {
  return {
    id: FOOD,
    name: 'Alimentari',
    icon: '🛒',
    color: '#16a34a',
    position: 0,
    updatedAt: T,
    ...changes,
  }
}

let seq = 0
function expense(changes: Partial<Expense> = {}): Expense {
  seq += 1
  return {
    id: `e0e0e0e0-e0e0-4e0e-8e0e-${String(seq).padStart(12, '0')}`,
    spentOn: '2027-03-05',
    amountCents: 1000,
    categoryId: FOOD,
    paidBy: null,
    note: null,
    createdBy: ME,
    createdAt: T,
    updatedAt: T,
    ...changes,
  }
}

function budget(changes: Partial<ExpenseBudget> = {}): ExpenseBudget {
  return {
    id: 'b0b0b0b0-b0b0-4b0b-8b0b-b0b0b0b0b0b0',
    categoryId: FOOD,
    validFrom: '2027-01-01',
    amountCents: 40000,
    updatedAt: T,
    ...changes,
  }
}

const CATEGORIES = [
  category(),
  category({ id: CAR, name: 'Auto', icon: '🚗', position: 1 }),
]

let changes: ExpenseChange[] = []

function Harness({
  route,
  expenses,
  budgets = [budget()],
  settings = false,
}: {
  route?: Route
  expenses: Expense[]
  budgets?: ExpenseBudget[]
  settings?: boolean
}) {
  const [state, dispatch] = useReducer(
    expenseReducer,
    expenseReducer(
      { ...initialExpenseState, realtime: 'live' },
      {
        type: 'loaded',
        expenseCategories: CATEGORIES,
        expenses,
        expenseBudgets: budgets,
      },
    ),
  )
  const data: Expenses = {
    state,
    reload: () => {},
    apply: (change) => {
      changes.push(change)
      dispatch({ type: 'change', change })
    },
  }
  return settings ? (
    <ExpenseCategoriesSettingsSection householdId={HOUSE} data={data} />
  ) : (
    <ExpensesSection
      householdId={HOUSE}
      route={route as Extract<Route, { name: 'expenses' }>}
      members={members}
      data={data}
    />
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  changes = []
  seq = 0
  // 10 March 2027 in Rome
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-03-10T09:00:00Z'))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('the month page', () => {
  it('total, categories with their budget, days and who paid', () => {
    render(
      <Harness
        route={{ name: 'expenses', month: null }}
        expenses={[
          expense({ amountCents: 30000, paidBy: YOU, note: 'Spesa grande' }),
          expense({
            spentOn: '2027-03-08',
            amountCents: 2550,
            categoryId: null,
          }),
          expense({ spentOn: '2027-02-27', amountCents: 99999 }),
        ]}
      />,
    )
    expect(screen.getByRole('heading', { name: 'marzo 2027' })).toBeTruthy()
    expect(screen.getByText('325,50 €')).toBeTruthy()
    const byCategory = screen.getByRole('region', { name: 'Per categoria' })
    expect(within(byCategory).getByText('Alimentari')).toBeTruthy()
    expect(within(byCategory).getByText(/su 400,00 €/)).toBeTruthy()
    expect(within(byCategory).getByText('Senza categoria')).toBeTruthy()
    expect(
      screen
        .getByRole('meter', { name: 'Budget di Alimentari' })
        .getAttribute('aria-valuenow'),
    ).toBe('75')
    // No alert under 80%
    expect(screen.queryByText(/vicino al budget|budget superato/)).toBeNull()
    expect(screen.getByText('pagata da Prova Due · Spesa grande')).toBeTruthy()
    expect(screen.getByText('venerdì 5 marzo')).toBeTruthy()
    expect(
      screen
        .getByRole('link', { name: /Mese prima: febbraio 2027/ })
        .getAttribute('href'),
    ).toBe('#/spese/2027-02')
  })

  it('warns near the budget (80%) and over it (100%)', () => {
    const { unmount } = render(
      <Harness
        route={{ name: 'expenses', month: null }}
        expenses={[expense({ amountCents: 32000 })]}
      />,
    )
    expect(screen.getByRole('status').textContent).toContain(
      'Alimentari: vicino al budget (320,00 € su 400,00 €)',
    )
    unmount()
    render(
      <Harness
        route={{ name: 'expenses', month: null }}
        expenses={[expense({ amountCents: 40000 })]}
      />,
    )
    expect(
      screen.getByText('Alimentari: budget superato (400,00 € su 400,00 €)'),
    ).toBeTruthy()
  })

  it('a past month keeps the budget it had', () => {
    render(
      <Harness
        route={{ name: 'expenses', month: '2027-02' }}
        expenses={[expense({ spentOn: '2027-02-10', amountCents: 35000 })]}
        budgets={[
          budget(),
          budget({
            id: 'b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1',
            validFrom: '2027-03-01',
            amountCents: 50000,
          }),
        ]}
      />,
    )
    expect(
      within(screen.getByRole('region', { name: 'Per categoria' })).getByText(
        /su 400,00 €/,
      ),
    ).toBeTruthy()
    expect(screen.getByText(/vicino al budget/)).toBeTruthy()
  })

  it('an empty month says so', () => {
    render(
      <Harness route={{ name: 'expenses', month: '2026-11' }} expenses={[]} />,
    )
    expect(screen.getByText('Nessuna spesa in questo mese.')).toBeTruthy()
  })
})

describe('new expense, change, copy, delete', () => {
  it('a new expense: amount in cents, then back to the month', async () => {
    const user = userEvent.setup()
    const saved = expense({ amountCents: 1250 })
    repos.expensesRepo.create.mockResolvedValue(saved)
    render(
      <Harness
        route={{ name: 'newExpense', copyOf: null } as Route}
        expenses={[]}
      />,
    )
    expect((screen.getByLabelText('Giorno') as HTMLInputElement).value).toBe(
      '2027-03-10',
    )
    await user.type(screen.getByLabelText('Importo (€)'), '12,5')
    await user.selectOptions(screen.getByLabelText('Categoria'), FOOD)
    await user.selectOptions(screen.getByLabelText('Chi ha pagato'), ME)
    await user.click(screen.getByRole('button', { name: 'Aggiungi spesa' }))
    expect(repos.expensesRepo.create).toHaveBeenCalledWith(HOUSE, {
      spentOn: '2027-03-10',
      amountCents: 1250,
      categoryId: FOOD,
      paidBy: ME,
      note: null,
    })
    expect(changes).toEqual([{ table: 'expenses', kind: 'upsert', row: saved }])
    expect(nav.navigate).toHaveBeenCalledWith(
      { name: 'expenses', month: null },
      { replace: true },
    )
  })

  it('a wrong amount is said, nothing is saved', async () => {
    const user = userEvent.setup()
    render(
      <Harness
        route={{ name: 'newExpense', copyOf: null } as Route}
        expenses={[]}
      />,
    )
    await user.type(screen.getByLabelText('Importo (€)'), '12,345')
    await user.click(screen.getByRole('button', { name: 'Aggiungi spesa' }))
    expect(screen.getByText('Al massimo 2 decimali (i centesimi)')).toBeTruthy()
    expect(repos.expensesRepo.create).not.toHaveBeenCalled()
  })

  it('"Copia" fills a new expense with the same data and today', () => {
    const original = expense({
      spentOn: '2027-02-03',
      amountCents: 4590,
      paidBy: YOU,
      note: 'Abbonamento',
    })
    render(
      <Harness
        route={{ name: 'newExpense', copyOf: original.id } as Route}
        expenses={[original]}
      />,
    )
    expect((screen.getByLabelText('Giorno') as HTMLInputElement).value).toBe(
      '2027-03-10',
    )
    expect(
      (screen.getByLabelText('Importo (€)') as HTMLInputElement).value,
    ).toBe('45,90')
    expect(
      (screen.getByLabelText('Chi ha pagato') as HTMLSelectElement).value,
    ).toBe(YOU)
    expect(
      (screen.getByLabelText('Nota (facoltativa)') as HTMLTextAreaElement)
        .value,
    ).toBe('Abbonamento')
  })

  it('changes an expense of another month and goes back to that month', async () => {
    const user = userEvent.setup()
    const original = expense({ spentOn: '2027-02-03' })
    repos.expensesRepo.update.mockResolvedValue({
      ...original,
      amountCents: 2000,
    })
    render(
      <Harness
        route={{ name: 'expense', expenseId: original.id } as Route}
        expenses={[original]}
      />,
    )
    const amount = screen.getByLabelText('Importo (€)')
    await user.clear(amount)
    await user.type(amount, '20')
    await user.click(screen.getByRole('button', { name: 'Salva' }))
    expect(repos.expensesRepo.update).toHaveBeenCalledWith(
      original.id,
      expect.objectContaining({ amountCents: 2000, spentOn: '2027-02-03' }),
    )
    expect(nav.navigate).toHaveBeenCalledWith(
      { name: 'expenses', month: '2027-02' },
      { replace: true },
    )
  })

  it('deletes after a confirmation that says the amount', async () => {
    const user = userEvent.setup()
    const original = expense({ amountCents: 1250 })
    repos.expensesRepo.remove.mockResolvedValue(undefined)
    render(
      <Harness
        route={{ name: 'expense', expenseId: original.id } as Route}
        expenses={[original]}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Elimina' }))
    expect(
      screen.getByText('Eliminare la spesa di 12,50 €? Non si può annullare.'),
    ).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Sì, elimina' }))
    expect(repos.expensesRepo.remove).toHaveBeenCalledWith(original.id)
    expect(changes).toEqual([
      { table: 'expenses', kind: 'delete', id: original.id },
    ])
  })

  it('an expense deleted on the other device', () => {
    render(
      <Harness
        route={
          {
            name: 'expense',
            expenseId: 'f0f0f0f0-f0f0-4f0f-8f0f-f0f0f0f0f0f0',
          } as Route
        }
        expenses={[]}
      />,
    )
    expect(
      screen.getByText(/Questa spesa non c’è più|Questa spesa non c'è più/),
    ).toBeTruthy()
  })

  it('who paid, when that person left the house, is shown empty', () => {
    const original = expense({ paidBy: '99999999-9999-4999-8999-999999999999' })
    render(
      <Harness
        route={{ name: 'expense', expenseId: original.id } as Route}
        expenses={[original]}
      />,
    )
    expect(
      (screen.getByLabelText('Chi ha pagato') as HTMLSelectElement).value,
    ).toBe('')
  })
})

describe('the months page', () => {
  it('twelve months with their totals', () => {
    render(
      <Harness
        route={{ name: 'expenseMonths' } as Route}
        expenses={[
          expense({ amountCents: 1000 }),
          expense({ spentOn: '2026-04-30', amountCents: 500 }),
          expense({ spentOn: '2026-03-31', amountCents: 99999 }), // 13 months ago
        ]}
      />,
    )
    expect(screen.getAllByRole('group')).toHaveLength(12)
    expect(screen.getByText('15,00 €')).toBeTruthy()
    expect(screen.queryByText('marzo 2026')).toBeNull()
  })
})

describe('categories and budgets', () => {
  it('a budget is saved from the current month on', async () => {
    const user = userEvent.setup()
    repos.expenseCategoriesRepo.update.mockResolvedValue(
      category({ id: CAR, name: 'Auto', icon: '🚗', position: 1 }),
    )
    repos.expenseBudgetsRepo.setFrom.mockResolvedValue(
      budget({
        id: 'b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2',
        categoryId: CAR,
        validFrom: '2027-03-01',
        amountCents: 15000,
      }),
    )
    render(<Harness settings expenses={[]} />)
    expect(screen.getByText('Budget: 400,00 € al mese')).toBeTruthy()
    expect(screen.getByText('Nessun budget')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Modifica Auto' }))
    expect(screen.getByText(/Vale da marzo 2027 in poi/)).toBeTruthy()
    await user.type(screen.getByLabelText(/Budget mensile/), '150')
    await user.click(screen.getByRole('button', { name: 'Salva' }))
    expect(repos.expenseBudgetsRepo.setFrom).toHaveBeenCalledWith(
      HOUSE,
      CAR,
      '2027-03-01',
      15000,
    )
    expect(screen.getByText('Budget: 150,00 € al mese')).toBeTruthy()
  })

  it('an unchanged budget is not written again', async () => {
    const user = userEvent.setup()
    repos.expenseCategoriesRepo.update.mockResolvedValue(
      category({ name: 'Cibo' }),
    )
    render(<Harness settings expenses={[]} />)
    await user.click(
      screen.getByRole('button', { name: 'Modifica Alimentari' }),
    )
    const name = screen.getByLabelText('Nome')
    await user.clear(name)
    await user.type(name, 'Cibo')
    await user.click(screen.getByRole('button', { name: 'Salva' }))
    expect(repos.expenseCategoriesRepo.update).toHaveBeenCalled()
    expect(repos.expenseBudgetsRepo.setFrom).not.toHaveBeenCalled()
  })

  it('emptying the budget means "no budget from this month"', async () => {
    const user = userEvent.setup()
    repos.expenseCategoriesRepo.update.mockResolvedValue(category())
    repos.expenseBudgetsRepo.setFrom.mockResolvedValue(
      budget({
        id: 'b3b3b3b3-b3b3-4b3b-8b3b-b3b3b3b3b3b3',
        validFrom: '2027-03-01',
        amountCents: null,
      }),
    )
    render(<Harness settings expenses={[]} />)
    await user.click(
      screen.getByRole('button', { name: 'Modifica Alimentari' }),
    )
    await user.clear(screen.getByLabelText(/Budget mensile/))
    await user.click(screen.getByRole('button', { name: 'Salva' }))
    expect(repos.expenseBudgetsRepo.setFrom).toHaveBeenCalledWith(
      HOUSE,
      FOOD,
      '2027-03-01',
      null,
    )
  })

  it('deleting a category says its expenses stay', async () => {
    const user = userEvent.setup()
    repos.expenseCategoriesRepo.remove.mockResolvedValue(undefined)
    const kept = [expense(), expense()]
    render(<Harness settings expenses={kept} />)
    await user.click(
      screen.getByRole('button', { name: 'Modifica Alimentari' }),
    )
    await user.click(screen.getByRole('button', { name: 'Elimina categoria' }))
    expect(
      screen.getByText(
        'Eliminare la categoria “Alimentari”? Le sue 2 spese restano, senza categoria. Anche il suo budget viene eliminato.',
      ),
    ).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Sì, elimina' }))
    expect(changes).toContainEqual({
      table: 'expenseCategories',
      kind: 'delete',
      id: FOOD,
    })
    expect(changes).toContainEqual({
      table: 'expenses',
      kind: 'upsert',
      row: { ...kept[0], categoryId: null },
    })
    expect(changes).toContainEqual({
      table: 'expenseBudgets',
      kind: 'delete',
      id: budget().id,
    })
  })
})
