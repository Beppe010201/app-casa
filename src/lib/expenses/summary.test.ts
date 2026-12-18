import { describe, expect, it } from 'vitest'
import {
  addMonthsTo,
  budgetAlerts,
  budgetFor,
  budgetPercent,
  budgetStatus,
  currentMonth,
  expensesOfMonth,
  firstDayOf,
  groupByDay,
  isMonthKey,
  lastMonths,
  monthLabel,
  monthOf,
  summarizeMonth,
  type BudgetLike,
  type ExpenseLike,
} from './summary.ts'

const food = { id: 'food', position: 0, name: 'Alimentari' }
const car = { id: 'car', position: 2, name: 'Auto' }
const fun = { id: 'fun', position: 1, name: 'Svago' }
const categories = [food, car, fun]

let seq = 0
function expense(
  spentOn: string,
  amountCents: number,
  categoryId: string | null,
  createdAt = `2027-01-01T00:00:${String(seq++ % 60).padStart(2, '0')}Z`,
): ExpenseLike {
  return { id: `e${seq}`, spentOn, amountCents, categoryId, createdAt }
}

describe('months', () => {
  it('reads, moves and names months', () => {
    expect(isMonthKey('2026-12')).toBe(true)
    expect(isMonthKey('2026-13')).toBe(false)
    expect(isMonthKey('2026-1')).toBe(false)
    expect(monthOf('2027-03-31')).toBe('2027-03')
    expect(firstDayOf('2027-03')).toBe('2027-03-01')
    expect(addMonthsTo('2026-12', 1)).toBe('2027-01')
    expect(addMonthsTo('2027-01', -1)).toBe('2026-12')
    expect(addMonthsTo('2027-03', -15)).toBe('2025-12')
    expect(addMonthsTo('2027-03', 0)).toBe('2027-03')
    expect(monthLabel('2026-12')).toBe('dicembre 2026')
    expect(monthLabel('2027-01')).toBe('gennaio 2027')
    expect(lastMonths('2027-02', 3)).toEqual(['2027-02', '2027-01', '2026-12'])
  })

  it('the current month is the one of Rome, whatever the device clock says', () => {
    // 31 December 23:30 UTC is already 1 January in Rome
    expect(currentMonth(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01')
    // 31 March 22:30 UTC is already 1 April in Rome (summer time, +2)
    expect(currentMonth(new Date('2027-03-31T22:30:00Z'))).toBe('2027-04')
    // 31 March 21:30 UTC is still 31 March in Rome
    expect(currentMonth(new Date('2027-03-31T21:30:00Z'))).toBe('2027-03')
    // 31 October 23:30 UTC: winter time again (+1), already 1 November
    expect(currentMonth(new Date('2027-10-31T23:30:00Z'))).toBe('2027-11')
  })
})

describe('budgets', () => {
  const budgets: BudgetLike[] = [
    { categoryId: 'food', validFrom: '2027-01-01', amountCents: 40000 },
    { categoryId: 'food', validFrom: '2027-04-01', amountCents: 45000 },
    { categoryId: 'food', validFrom: '2027-06-01', amountCents: null },
    { categoryId: 'car', validFrom: '2027-02-01', amountCents: 10000 },
  ]

  it('a change is valid from its month on; past months keep the old one', () => {
    expect(budgetFor(budgets, 'food', '2026-12')).toBeNull()
    expect(budgetFor(budgets, 'food', '2027-01')).toBe(40000)
    expect(budgetFor(budgets, 'food', '2027-03')).toBe(40000)
    expect(budgetFor(budgets, 'food', '2027-04')).toBe(45000)
    expect(budgetFor(budgets, 'food', '2027-05')).toBe(45000)
    // "No budget from this month on"
    expect(budgetFor(budgets, 'food', '2027-06')).toBeNull()
    expect(budgetFor(budgets, 'food', '2028-01')).toBeNull()
    expect(budgetFor(budgets, 'car', '2027-12')).toBe(10000)
    expect(budgetFor(budgets, 'fun', '2027-12')).toBeNull()
  })

  it('the order of the rows does not matter', () => {
    expect(budgetFor([...budgets].reverse(), 'food', '2027-05')).toBe(45000)
  })

  it('warns from 80%, red from 100%', () => {
    expect(budgetStatus(5000, null)).toBe('none')
    expect(budgetStatus(0, 10000)).toBe('ok')
    expect(budgetStatus(7999, 10000)).toBe('ok')
    expect(budgetStatus(8000, 10000)).toBe('near')
    expect(budgetStatus(9999, 10000)).toBe('near')
    expect(budgetStatus(10000, 10000)).toBe('over')
    expect(budgetStatus(12000, 10000)).toBe('over')
    // 80% of 333 is 266,4: 266 is not yet near, 267 is
    expect(budgetStatus(266, 333)).toBe('ok')
    expect(budgetStatus(267, 333)).toBe('near')
  })

  it('bars never go past 100%', () => {
    expect(budgetPercent(5000, 10000)).toBe(50)
    expect(budgetPercent(15000, 10000)).toBe(100)
    expect(budgetPercent(1, 3)).toBe(33)
  })
})

describe('summarizeMonth', () => {
  const budgets: BudgetLike[] = [
    { categoryId: 'food', validFrom: '2027-01-01', amountCents: 10000 },
    { categoryId: 'car', validFrom: '2027-01-01', amountCents: 20000 },
  ]
  const expenses = [
    expense('2027-03-01', 6000, 'food'),
    expense('2027-03-31', 2500, 'food'),
    expense('2027-03-15', 1000, null),
    expense('2027-03-16', 500, 'deleted-category'),
    expense('2027-04-01', 99999, 'food'), // next month
    expense('2027-02-28', 99999, 'fun'), // month before
    expense('2027-03-10', 3000, 'fun'),
  ]

  it('totals of the month by category, in the household order', () => {
    const summary = summarizeMonth('2027-03', expenses, categories, budgets)
    expect(summary.totalCents).toBe(13000)
    expect(summary.count).toBe(5)
    expect(
      summary.rows.map((row) => [
        row.category?.name ?? 'Senza categoria',
        row.spentCents,
        row.budgetCents,
        row.status,
      ]),
    ).toEqual([
      ['Alimentari', 8500, 10000, 'near'],
      ['Svago', 3000, null, 'none'],
      // A category with a budget is shown even without expenses
      ['Auto', 0, 20000, 'ok'],
      // Unknown categories count as "Senza categoria"
      ['Senza categoria', 1500, null, 'none'],
    ])
  })

  it('an empty month: only categories with a budget', () => {
    const summary = summarizeMonth('2026-11', expenses, categories, [])
    expect(summary).toEqual({
      month: '2026-11',
      totalCents: 0,
      count: 0,
      rows: [],
    })
  })

  it('alerts: over first, then near', () => {
    const more = [...expenses, expense('2027-03-20', 25000, 'car')]
    const summary = summarizeMonth('2027-03', more, categories, budgets)
    expect(
      budgetAlerts(summary).map((row) => [row.category?.id, row.status]),
    ).toEqual([
      ['car', 'over'],
      ['food', 'near'],
    ])
    expect(
      budgetAlerts(summarizeMonth('2027-03', [], categories, budgets)),
    ).toEqual([])
  })

  it('expensesOfMonth keeps only the days of the month', () => {
    expect(expensesOfMonth(expenses, '2027-03')).toHaveLength(5)
    expect(expensesOfMonth(expenses, '2027-04')).toHaveLength(1)
  })
})

describe('groupByDay', () => {
  it('newest day first; in a day, the last written first', () => {
    const a = expense('2027-03-01', 100, null, '2027-03-01T08:00:00Z')
    const b = expense('2027-03-02', 200, null, '2027-03-02T08:00:00Z')
    const c = expense('2027-03-01', 300, null, '2027-03-01T09:00:00Z')
    const days = groupByDay([a, b, c])
    expect(
      days.map((day) => [
        day.day,
        day.totalCents,
        day.expenses.map((e) => e.id),
      ]),
    ).toEqual([
      ['2027-03-02', 200, [b.id]],
      ['2027-03-01', 400, [c.id, a.id]],
    ])
    expect(groupByDay([])).toEqual([])
  })
})
