import { hashOf } from '@/app/routes.ts'
import { colorBackground } from '@/components/colorClasses.ts'
import type {
  Expense,
  ExpenseBudget,
  ExpenseCategory,
  Member,
} from '@/data/types.ts'
import { dayTitle } from '@/features/calendar/format.ts'
import { formatCents } from '@/lib/expenses/money.ts'
import {
  addMonthsTo,
  budgetAlerts,
  budgetPercent,
  expensesOfMonth,
  groupByDay,
  monthLabel,
  summarizeMonth,
  type BudgetStatus,
  type CategoryRow,
  type MonthKey,
} from '@/lib/expenses/summary.ts'
import { memberLabel } from './expenseText.ts'

interface ExpensesMonthPageProps {
  month: MonthKey
  /** The month of today (Europe/Rome). */
  current: MonthKey
  categories: readonly ExpenseCategory[]
  expenses: readonly Expense[]
  budgets: readonly ExpenseBudget[]
  members: readonly Member[]
}

const BAR: Record<BudgetStatus, string> = {
  none: 'bg-slate-400',
  ok: 'bg-teal-600',
  near: 'bg-amber-500',
  over: 'bg-red-600',
}

const linkClass =
  'rounded font-medium text-teal-800 underline underline-offset-2 hover:text-teal-950 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none'

function categoryName(row: CategoryRow<ExpenseCategory>): string {
  return row.category ? row.category.name : 'Senza categoria'
}

/** "Alimentari: 340,00 € di 400,00 € (85%)" and the like, in words. */
function alertText(row: CategoryRow<ExpenseCategory>): string {
  const spent = formatCents(row.spentCents)
  const budget = formatCents(row.budgetCents ?? 0)
  return row.status === 'over'
    ? `${categoryName(row)}: budget superato (${spent} su ${budget})`
    : `${categoryName(row)}: vicino al budget (${spent} su ${budget})`
}

/** The expenses of one month: totals by category with the budgets, then the days. */
export function ExpensesMonthPage({
  month,
  current,
  categories,
  expenses,
  budgets,
  members,
}: ExpensesMonthPageProps) {
  const summary = summarizeMonth(month, expenses, categories, budgets)
  const alerts = budgetAlerts(summary)
  const days = groupByDay(expensesOfMonth(expenses, month))
  const byId = new Map(categories.map((category) => [category.id, category]))
  const thisYear = Number(current.slice(0, 4))
  const monthRoute = (key: MonthKey) =>
    hashOf({ name: 'expenses', month: key === current ? null : key })

  return (
    <div className="flex flex-col gap-5">
      <nav
        aria-label="Mese"
        className="flex items-center justify-between gap-2"
      >
        <a
          href={monthRoute(addMonthsTo(month, -1))}
          aria-label={`Mese prima: ${monthLabel(addMonthsTo(month, -1))}`}
          className="flex size-11 items-center justify-center rounded-lg text-xl text-slate-700 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
        >
          <span aria-hidden="true">‹</span>
        </a>
        <h2 className="text-center text-lg font-semibold first-letter:uppercase">
          {monthLabel(month)}
        </h2>
        <a
          href={monthRoute(addMonthsTo(month, 1))}
          aria-label={`Mese dopo: ${monthLabel(addMonthsTo(month, 1))}`}
          className="flex size-11 items-center justify-center rounded-lg text-xl text-slate-700 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
        >
          <span aria-hidden="true">›</span>
        </a>
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p>
          <span className="text-sm text-slate-600">Totale del mese</span>
          <br />
          <span className="text-2xl font-semibold">
            {formatCents(summary.totalCents)}
          </span>
        </p>
        <a
          href={hashOf({ name: 'newExpense', copyOf: null })}
          className="inline-flex min-h-11 items-center rounded-lg bg-teal-700 px-4 py-2 font-medium text-white hover:bg-teal-800 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          Nuova spesa
        </a>
      </div>

      {alerts.length > 0 && (
        <div
          role="status"
          className={`flex flex-col gap-1 rounded-lg p-3 ring-1 ${
            alerts[0]!.status === 'over'
              ? 'bg-red-50 text-red-900 ring-red-200'
              : 'bg-amber-50 text-amber-900 ring-amber-200'
          }`}
        >
          {alerts.map((row) => (
            <p key={row.category?.id ?? 'none'}>{alertText(row)}</p>
          ))}
        </div>
      )}

      {summary.rows.length > 0 && (
        <section aria-labelledby="by-category" className="flex flex-col gap-2">
          <h3 id="by-category" className="font-semibold">
            Per categoria
          </h3>
          <ul className="flex flex-col gap-3">
            {summary.rows.map((row) => (
              <li
                key={row.category?.id ?? 'none'}
                className="flex flex-col gap-1"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <span aria-hidden="true">{row.category?.icon ?? '·'}</span>
                    <span className="wrap-break-word">{categoryName(row)}</span>
                  </span>
                  <span className="ml-auto text-right">
                    {formatCents(row.spentCents)}
                    {row.budgetCents !== null && (
                      <span className="text-sm text-slate-600">
                        {` su ${formatCents(row.budgetCents)}`}
                      </span>
                    )}
                  </span>
                </div>
                {row.budgetCents !== null && (
                  <div
                    role="meter"
                    aria-label={`Budget di ${categoryName(row)}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={budgetPercent(
                      row.spentCents,
                      row.budgetCents,
                    )}
                    aria-valuetext={`${Math.floor((row.spentCents * 100) / row.budgetCents)}% del budget`}
                    className="h-2 overflow-hidden rounded-full bg-slate-200"
                  >
                    <div
                      className={`h-full rounded-full ${BAR[row.status]}`}
                      style={{
                        width: `${budgetPercent(row.spentCents, row.budgetCents)}%`,
                      }}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="by-day" className="flex flex-col gap-2">
        <h3 id="by-day" className="font-semibold">
          Spese del mese
        </h3>
        {days.length === 0 ? (
          <p className="text-slate-600">Nessuna spesa in questo mese.</p>
        ) : (
          days.map((day) => (
            <div key={day.day} className="flex flex-col gap-1">
              <h4 className="flex flex-wrap justify-between gap-x-3 text-sm font-medium text-slate-600 first-letter:uppercase">
                <span>{dayTitle(day.day, thisYear)}</span>
                <span>{formatCents(day.totalCents)}</span>
              </h4>
              <ul className="flex flex-col">
                {day.expenses.map((expense) => {
                  const category =
                    expense.categoryId !== null
                      ? byId.get(expense.categoryId)
                      : undefined
                  const payer = members.find((m) => m.userId === expense.paidBy)
                  return (
                    <li key={expense.id}>
                      <a
                        href={hashOf({
                          name: 'expense',
                          expenseId: expense.id,
                        })}
                        className="flex flex-wrap items-center gap-x-3 rounded-lg px-2 py-2 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
                      >
                        <span className="flex min-w-0 flex-[1_1_10rem] items-center gap-2">
                          <span
                            aria-hidden="true"
                            className={`size-3 shrink-0 rounded-full ${
                              category
                                ? colorBackground(category.color)
                                : 'bg-slate-300'
                            }`}
                          />
                          <span className="flex min-w-0 flex-col">
                            <span className="wrap-break-word">
                              {category
                                ? `${category.icon} ${category.name}`
                                : 'Senza categoria'}
                            </span>
                            {(expense.note || payer) && (
                              <span className="text-sm wrap-break-word text-slate-600">
                                {[
                                  payer && `pagata da ${memberLabel(payer)}`,
                                  expense.note,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="ml-auto font-medium">
                          {formatCents(expense.amountCents)}
                        </span>
                      </a>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))
        )}
      </section>

      <p className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <a href={hashOf({ name: 'expenseMonths' })} className={linkClass}>
          Spese per mese
        </a>
        <a href={hashOf({ name: 'expenseCategories' })} className={linkClass}>
          Categorie e budget
        </a>
      </p>
    </div>
  )
}
