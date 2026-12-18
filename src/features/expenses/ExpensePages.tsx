import { useState } from 'react'
import { navigate } from '@/app/useRoute.ts'
import { hashOf } from '@/app/routes.ts'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { OnlineOnly } from '@/components/OnlineOnly.tsx'
import { expensesRepo } from '@/data/expensesRepo.ts'
import type { ExpenseChange } from '@/data/expensesRealtime.ts'
import type { Expense, ExpenseCategory, Member } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { formatCents } from '@/lib/expenses/money.ts'
import { monthOf } from '@/lib/expenses/summary.ts'
import type { LocalDate } from '@/lib/recurrence/localDate.ts'
import type { ExpenseFormValues } from '@/lib/validation/expenseForms.ts'
import { ExpenseForm } from './ExpenseForm.tsx'
import { emptyExpenseForm, expenseFormFrom } from './expenseText.ts'

interface PageProps {
  householdId: string
  categories: readonly ExpenseCategory[]
  members: readonly Member[]
  apply: (change: ExpenseChange) => void
  /** Today in Europe/Rome. */
  today: LocalDate
}

function fieldsOf(values: ExpenseFormValues) {
  return {
    spentOn: values.spentOn,
    amountCents: values.amount,
    categoryId: values.categoryId,
    paidBy: values.paidBy,
    note: values.note,
  }
}

/** Back to the month of the expense. */
function monthRouteOf(spentOn: string, today: LocalDate) {
  const month = monthOf(spentOn)
  return {
    name: 'expenses' as const,
    month: month === monthOf(today) ? null : month,
  }
}

/** New expense: today, or a copy of another expense (with today's date). */
export function NewExpensePage({
  householdId,
  categories,
  members,
  apply,
  today,
  copyOf,
}: PageProps & { copyOf: Expense | null }) {
  const initial = copyOf
    ? expenseFormFrom(copyOf, today)
    : emptyExpenseForm(today)
  return (
    <div className="flex flex-col gap-4">
      {copyOf && (
        <p className="text-sm text-slate-600">
          Copia di una spesa: controlla il giorno e l&apos;importo.
        </p>
      )}
      <OnlineOnly what="scrivere le spese">
        <ExpenseForm
          initial={initial}
          categories={categories}
          members={members}
          submitLabel="Aggiungi spesa"
          onSubmit={async (values) => {
            const saved = await expensesRepo.create(
              householdId,
              fieldsOf(values),
            )
            apply({ table: 'expenses', kind: 'upsert', row: saved })
            navigate(monthRouteOf(saved.spentOn, today), { replace: true })
          }}
          onCancel={() => window.history.back()}
        />
      </OnlineOnly>
    </div>
  )
}

/** One expense: change it, copy it, delete it. */
export function ExpensePage({
  categories,
  members,
  apply,
  today,
  expense,
}: PageProps & { expense: Expense }) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()

  async function remove() {
    setFailure(undefined)
    setBusy(true)
    try {
      await expensesRepo.remove(expense.id)
      apply({ table: 'expenses', kind: 'delete', id: expense.id })
      navigate(monthRouteOf(expense.spentOn, today), { replace: true })
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <a
        href={hashOf(monthRouteOf(expense.spentOn, today))}
        className="self-start rounded text-sm font-medium text-teal-800 underline underline-offset-2 hover:text-teal-950 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
      >
        ‹ Spese
      </a>
      <OnlineOnly what="modificare le spese">
        <ExpenseForm
          // A change from the other device fills the form again
          key={expense.updatedAt}
          initial={expenseFormFrom(expense)}
          categories={categories}
          members={members}
          submitLabel="Salva"
          onSubmit={async (values) => {
            const saved = await expensesRepo.update(
              expense.id,
              fieldsOf(values),
            )
            apply({ table: 'expenses', kind: 'upsert', row: saved })
            navigate(monthRouteOf(saved.spentOn, today), { replace: true })
          }}
          onCancel={() => window.history.back()}
        >
          <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
            <a
              href={hashOf({ name: 'newExpense', copyOf: expense.id })}
              className="inline-flex min-h-11 items-center rounded-lg px-4 py-2 font-medium text-slate-800 ring-1 ring-slate-300 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
            >
              Copia
            </a>
            {!confirmDelete && (
              <Button
                variant="danger"
                className="ml-auto"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              >
                Elimina
              </Button>
            )}
          </div>
          {confirmDelete && (
            <div
              role="group"
              aria-label="Conferma eliminazione"
              className="flex flex-col gap-3 rounded-lg bg-red-50 p-3 ring-1 ring-red-200"
            >
              <p className="text-sm text-red-900">
                {`Eliminare la spesa di ${formatCents(expense.amountCents)}? Non si può annullare.`}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="danger"
                  busy={busy}
                  disabled={busy}
                  onClick={() => void remove()}
                >
                  Sì, elimina
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setConfirmDelete(false)}
                >
                  No
                </Button>
              </div>
            </div>
          )}
          {failure && <Notice kind="error">{failure}</Notice>}
        </ExpenseForm>
      </OnlineOnly>
    </div>
  )
}
