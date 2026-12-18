import type { Route } from '@/app/routes.ts'
import { OnlineOnly } from '@/components/OnlineOnly.tsx'
import type { Member } from '@/data/types.ts'
import { currentMonth } from '@/lib/expenses/summary.ts'
import { todayIn } from '@/lib/recurrence/zoned.ts'
import { ExpenseCategoriesScreen } from './ExpenseCategoriesScreen.tsx'
import { ExpenseMonthsPage } from './ExpenseMonthsPage.tsx'
import { ExpensePage, NewExpensePage } from './ExpensePages.tsx'
import { ExpensesMonthPage } from './ExpensesMonthPage.tsx'
import { ExpenseLoading, ExpenseStatus } from './ExpenseStatus.tsx'
import { isExpensesReady } from './expensesState.ts'
import type { Expenses } from './useExpenses.ts'

type ExpenseRoute = Extract<
  Route,
  { name: 'expenses' | 'expenseMonths' | 'expense' | 'newExpense' }
>

interface ExpensesSectionProps {
  householdId: string
  route: ExpenseRoute
  members: readonly Member[]
  /** Data of the expenses (read once for the whole app: the menu uses it). */
  data: Expenses
}

/** The Spese section: a month, the months, one expense, a new one. */
export function ExpensesSection({
  householdId,
  route,
  members,
  data,
}: ExpensesSectionProps) {
  const { state, apply, reload } = data
  const today = todayIn()
  const current = currentMonth()

  if (!isExpensesReady(state)) {
    return (
      <div className="flex flex-col gap-4">
        <ExpenseStatus state={state} reload={reload} />
        <ExpenseLoading state={state} />
      </div>
    )
  }

  const common = {
    householdId,
    categories: state.expenseCategories,
    members,
    apply,
    today,
  }

  let page
  switch (route.name) {
    case 'expenses':
      page = (
        <ExpensesMonthPage
          month={route.month ?? current}
          current={current}
          categories={state.expenseCategories}
          expenses={state.expenses}
          budgets={state.expenseBudgets}
          members={members}
        />
      )
      break
    case 'expenseMonths':
      page = (
        <ExpenseMonthsPage
          current={current}
          categories={state.expenseCategories}
          expenses={state.expenses}
          budgets={state.expenseBudgets}
        />
      )
      break
    case 'newExpense': {
      const copyOf =
        route.copyOf === null
          ? null
          : (state.expenses.find((e) => e.id === route.copyOf) ?? null)
      page = <NewExpensePage {...common} copyOf={copyOf} />
      break
    }
    case 'expense': {
      const expense = state.expenses.find((e) => e.id === route.expenseId)
      page = expense ? (
        <ExpensePage {...common} expense={expense} />
      ) : (
        <p className="text-slate-600">
          Questa spesa non c&apos;è più: forse è stata eliminata sull&apos;altro
          dispositivo.
        </p>
      )
      break
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <ExpenseStatus state={state} reload={reload} />
      {page}
    </div>
  )
}

/** Settings → Categorie delle spese. */
export function ExpenseCategoriesSettingsSection({
  householdId,
  data,
}: {
  householdId: string
  data: Expenses
}) {
  const { state, apply, reload } = data
  return (
    <div className="flex flex-col gap-4">
      <ExpenseStatus state={state} reload={reload} />
      {!isExpensesReady(state) ? (
        <ExpenseLoading state={state} />
      ) : (
        <OnlineOnly what="modificare le categorie e i budget">
          <ExpenseCategoriesScreen
            householdId={householdId}
            categories={state.expenseCategories}
            expenses={state.expenses}
            budgets={state.expenseBudgets}
            current={currentMonth()}
            apply={apply}
            reload={reload}
          />
        </OnlineOnly>
      )}
    </div>
  )
}
