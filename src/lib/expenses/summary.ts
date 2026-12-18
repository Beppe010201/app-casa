// Months, totals and budgets of the expenses. Pure functions: the screens
// pass in what the data layer has read.
//
// An expense has a day (not a moment), so its month never depends on a time
// zone. Only "the current month" does: it is the month of today in the
// household's time zone (Europe/Rome), even on a phone abroad.

import { MONTH_LONG } from '@/lib/recurrence/describe.ts'
import type { LocalDate } from '@/lib/recurrence/localDate.ts'
import { HOME_TIMEZONE, todayIn } from '@/lib/recurrence/zoned.ts'

/** A month as "YYYY-MM", e.g. "2026-12". */
export type MonthKey = string

/** Warning from this share of the budget (80%), red from 100%. */
export const BUDGET_NEAR_PERCENT = 80

export interface ExpenseLike {
  id: string
  spentOn: LocalDate
  amountCents: number
  categoryId: string | null
  createdAt: string
}

export interface CategoryLike {
  id: string
  position: number
  name: string
}

export interface BudgetLike {
  categoryId: string
  /** First day of the month the amount is valid from. */
  validFrom: LocalDate
  /** null = no budget from that month on. */
  amountCents: number | null
}

export function isMonthKey(value: string): boolean {
  const match = /^(\d{4})-(\d{2})$/.exec(value)
  if (!match) return false
  const month = Number(match[2])
  return month >= 1 && month <= 12
}

export function monthOf(day: LocalDate): MonthKey {
  return day.slice(0, 7)
}

export function firstDayOf(month: MonthKey): LocalDate {
  return `${month}-01`
}

export function addMonthsTo(month: MonthKey, count: number): MonthKey {
  const year = Number(month.slice(0, 4))
  const index = year * 12 + Number(month.slice(5, 7)) - 1 + count
  const newYear = Math.floor(index / 12)
  const newMonth = index - newYear * 12 + 1
  return `${String(newYear).padStart(4, '0')}-${String(newMonth).padStart(2, '0')}`
}

/** The month of today in the household's time zone. */
export function currentMonth(now: Date = new Date()): MonthKey {
  return monthOf(todayIn(HOME_TIMEZONE, now))
}

/** "dicembre 2026" */
export function monthLabel(month: MonthKey): string {
  return `${MONTH_LONG[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`
}

/** The last `count` months up to `last`, newest first. */
export function lastMonths(last: MonthKey, count: number): MonthKey[] {
  return Array.from({ length: count }, (_, i) => addMonthsTo(last, -i))
}

/**
 * The budget of a category in a month: the amount of the latest row valid
 * from that month or before. null = no budget.
 */
export function budgetFor(
  budgets: readonly BudgetLike[],
  categoryId: string,
  month: MonthKey,
): number | null {
  const day = firstDayOf(month)
  let found: BudgetLike | null = null
  for (const budget of budgets) {
    if (budget.categoryId !== categoryId || budget.validFrom > day) continue
    if (!found || budget.validFrom > found.validFrom) found = budget
  }
  return found?.amountCents ?? null
}

export type BudgetStatus = 'none' | 'ok' | 'near' | 'over'

/** "near" from 80% of the budget, "over" from 100% (reached counts as over). */
export function budgetStatus(
  spentCents: number,
  budgetCents: number | null,
): BudgetStatus {
  if (budgetCents === null) return 'none'
  if (spentCents >= budgetCents) return 'over'
  // Whole numbers only: spent / budget >= 80 / 100
  if (spentCents * 100 >= budgetCents * BUDGET_NEAR_PERCENT) return 'near'
  return 'ok'
}

/** Share of the budget spent, for the bars: 0–100 (capped). */
export function budgetPercent(spentCents: number, budgetCents: number): number {
  if (budgetCents <= 0) return 100
  return Math.min(100, Math.floor((spentCents * 100) / budgetCents))
}

export interface CategoryRow<C extends CategoryLike> {
  /** null = "Senza categoria". */
  category: C | null
  spentCents: number
  budgetCents: number | null
  status: BudgetStatus
}

export interface MonthSummary<C extends CategoryLike> {
  month: MonthKey
  totalCents: number
  count: number
  /**
   * Categories with expenses or a budget in the month, in the household's
   * order; "Senza categoria" last, only when it has expenses.
   */
  rows: CategoryRow<C>[]
}

export function expensesOfMonth<E extends ExpenseLike>(
  expenses: readonly E[],
  month: MonthKey,
): E[] {
  return expenses.filter((expense) => monthOf(expense.spentOn) === month)
}

export function summarizeMonth<C extends CategoryLike>(
  month: MonthKey,
  expenses: readonly ExpenseLike[],
  categories: readonly C[],
  budgets: readonly BudgetLike[],
): MonthSummary<C> {
  const spent = new Map<string | null, number>()
  let totalCents = 0
  let count = 0
  const known = new Set(categories.map((category) => category.id))
  for (const expense of expenses) {
    if (monthOf(expense.spentOn) !== month) continue
    // A category not (yet) known counts as "Senza categoria"
    const key =
      expense.categoryId !== null && known.has(expense.categoryId)
        ? expense.categoryId
        : null
    spent.set(key, (spent.get(key) ?? 0) + expense.amountCents)
    totalCents += expense.amountCents
    count += 1
  }

  const rows: CategoryRow<C>[] = []
  const ordered = [...categories].sort(
    (a, b) => a.position - b.position || a.name.localeCompare(b.name, 'it'),
  )
  for (const category of ordered) {
    const spentCents = spent.get(category.id) ?? 0
    const budgetCents = budgetFor(budgets, category.id, month)
    if (spentCents === 0 && budgetCents === null) continue
    rows.push({
      category,
      spentCents,
      budgetCents,
      status: budgetStatus(spentCents, budgetCents),
    })
  }
  const loose = spent.get(null) ?? 0
  if (loose > 0) {
    rows.push({
      category: null,
      spentCents: loose,
      budgetCents: null,
      status: 'none',
    })
  }
  return { month, totalCents, count, rows }
}

/** Rows to warn about: near the budget or over it ("over" first). */
export function budgetAlerts<C extends CategoryLike>(
  summary: MonthSummary<C>,
): CategoryRow<C>[] {
  const alerts = summary.rows.filter(
    (row) => row.status === 'near' || row.status === 'over',
  )
  return [
    ...alerts.filter((row) => row.status === 'over'),
    ...alerts.filter((row) => row.status === 'near'),
  ]
}

export interface ExpenseDay<E extends ExpenseLike> {
  day: LocalDate
  totalCents: number
  expenses: E[]
}

/** Expenses by day, newest day first; in a day, the last written first. */
export function groupByDay<E extends ExpenseLike>(
  expenses: readonly E[],
): ExpenseDay<E>[] {
  const days = new Map<LocalDate, E[]>()
  for (const expense of expenses) {
    const list = days.get(expense.spentOn) ?? []
    list.push(expense)
    days.set(expense.spentOn, list)
  }
  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([day, list]) => {
      const sorted = [...list].sort((a, b) =>
        a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0,
      )
      return {
        day,
        totalCents: sorted.reduce((sum, e) => sum + e.amountCents, 0),
        expenses: sorted,
      }
    })
}
