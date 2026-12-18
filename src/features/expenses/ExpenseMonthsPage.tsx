import { hashOf } from '@/app/routes.ts'
import type { Expense, ExpenseBudget, ExpenseCategory } from '@/data/types.ts'
import { formatCents } from '@/lib/expenses/money.ts'
import {
  lastMonths,
  monthLabel,
  summarizeMonth,
  type MonthKey,
} from '@/lib/expenses/summary.ts'

/** How many months the page shows (one year). */
export const MONTHS_SHOWN = 12

interface ExpenseMonthsPageProps {
  current: MonthKey
  categories: readonly ExpenseCategory[]
  expenses: readonly Expense[]
  budgets: readonly ExpenseBudget[]
}

/** The last twelve months: total of each, by category on request. */
export function ExpenseMonthsPage({
  current,
  categories,
  expenses,
  budgets,
}: ExpenseMonthsPageProps) {
  const months = lastMonths(current, MONTHS_SHOWN).map((month) =>
    summarizeMonth(month, expenses, categories, budgets),
  )
  const yearTotal = months.reduce((sum, month) => sum + month.totalCents, 0)

  return (
    <div className="flex flex-col gap-4">
      <a
        href={hashOf({ name: 'expenses', month: null })}
        className="self-start rounded text-sm font-medium text-teal-800 underline underline-offset-2 hover:text-teal-950 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
      >
        ‹ Spese
      </a>
      <p>
        <span className="text-sm text-slate-600">Ultimi 12 mesi</span>
        <br />
        <span className="text-2xl font-semibold">{formatCents(yearTotal)}</span>
      </p>
      <ul className="flex flex-col gap-1">
        {months.map((month) => (
          <li key={month.month}>
            <details className="rounded-lg ring-1 ring-slate-200 open:bg-slate-50">
              <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 rounded-lg px-3 py-2 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none">
                <span className="flex-1 font-medium first-letter:uppercase">
                  {monthLabel(month.month)}
                </span>
                <span>{formatCents(month.totalCents)}</span>
              </summary>
              <div className="flex flex-col gap-2 px-3 pb-3">
                {month.rows.filter((row) => row.spentCents > 0).length === 0 ? (
                  <p className="text-sm text-slate-600">Nessuna spesa.</p>
                ) : (
                  <ul className="flex flex-col gap-1 text-sm">
                    {month.rows
                      .filter((row) => row.spentCents > 0)
                      .map((row) => (
                        <li
                          key={row.category?.id ?? 'none'}
                          className="flex flex-wrap justify-between gap-x-3"
                        >
                          <span className="min-w-0 wrap-break-word">
                            {row.category
                              ? `${row.category.icon} ${row.category.name}`
                              : 'Senza categoria'}
                          </span>
                          <span>
                            {formatCents(row.spentCents)}
                            {row.budgetCents !== null &&
                              ` su ${formatCents(row.budgetCents)}`}
                          </span>
                        </li>
                      ))}
                  </ul>
                )}
                <a
                  href={hashOf({
                    name: 'expenses',
                    month: month.month === current ? null : month.month,
                  })}
                  className="self-start rounded text-sm font-medium text-teal-800 underline underline-offset-2 hover:text-teal-950 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
                >
                  Apri il mese
                </a>
              </div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  )
}
