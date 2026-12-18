import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { ColorPicker } from '@/components/ColorPicker.tsx'
import { EmojiPicker } from '@/components/EmojiPicker.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import {
  expenseBudgetsRepo,
  expenseCategoriesRepo,
} from '@/data/expensesRepo.ts'
import type { ExpenseChange } from '@/data/expensesRealtime.ts'
import type { Expense, ExpenseBudget, ExpenseCategory } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { centsToInput } from '@/lib/expenses/money.ts'
import {
  budgetFor,
  firstDayOf,
  monthLabel,
  type MonthKey,
} from '@/lib/expenses/summary.ts'
import { PALETTE } from '@/lib/palette.ts'
import { nextPosition } from '@/lib/shopping/ordering.ts'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import { expenseCategoryFormSchema } from '@/lib/validation/expenseForms.ts'
import { deleteCategoryText } from './expenseText.ts'

interface ExpenseCategoryEditorProps {
  householdId: string
  /** Absent: a new category. */
  category?: ExpenseCategory
  categories: readonly ExpenseCategory[]
  expenses: readonly Expense[]
  budgets: readonly ExpenseBudget[]
  /** The month of today: a new budget is valid from it on. */
  current: MonthKey
  apply: (change: ExpenseChange) => void
  onClose: () => void
  /** Read by screen readers after a save or a delete. */
  onDone: (message: string) => void
}

/** A color not used yet, so a new category is easy to tell apart. */
function freeColor(categories: readonly ExpenseCategory[]): string {
  const used = new Set(categories.map((category) => category.color))
  return (PALETTE.find((color) => !used.has(color.value)) ?? PALETTE[0]!).value
}

export function ExpenseCategoryEditor({
  householdId,
  category,
  categories,
  expenses,
  budgets,
  current,
  apply,
  onClose,
  onDone,
}: ExpenseCategoryEditorProps) {
  const budgetNow = category ? budgetFor(budgets, category.id, current) : null
  const [form, setForm] = useState({
    name: category?.name ?? '',
    icon: category?.icon ?? '',
    color: category?.color ?? freeColor(categories),
    budget: budgetNow === null ? '' : centsToInput(budgetNow),
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState<'save' | 'delete'>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const count = expenses.filter((e) => e.categoryId === category?.id).length

  async function save(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const others = categories
      .filter((other) => other.id !== category?.id)
      .map((other) => other.name)
    const parsed = expenseCategoryFormSchema(others).safeParse(form)
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setBusy('save')
    const { budget, ...fields } = parsed.data
    try {
      const saved = category
        ? await expenseCategoriesRepo.update(category.id, fields)
        : await expenseCategoriesRepo.create({
            householdId,
            ...fields,
            position: nextPosition(categories),
          })
      apply({ table: 'expenseCategories', kind: 'upsert', row: saved })
      // The budget changes from this month on: past months keep theirs
      if (budget !== budgetNow) {
        const row = await expenseBudgetsRepo.setFrom(
          householdId,
          saved.id,
          firstDayOf(current),
          budget,
        )
        apply({ table: 'expenseBudgets', kind: 'upsert', row })
      }
      onDone(
        category
          ? `Categoria ${saved.name} salvata`
          : `Categoria ${saved.name} aggiunta`,
      )
      onClose()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(undefined)
    }
  }

  async function remove() {
    if (!category) return
    setFailure(undefined)
    setBusy('delete')
    try {
      await expenseCategoriesRepo.remove(category.id)
      apply({ table: 'expenseCategories', kind: 'delete', id: category.id })
      // The database keeps the expenses (without category) and deletes the
      // budgets: show it now, without waiting for the events
      for (const expense of expenses) {
        if (expense.categoryId === category.id) {
          apply({
            table: 'expenses',
            kind: 'upsert',
            row: { ...expense, categoryId: null },
          })
        }
      }
      for (const budget of budgets) {
        if (budget.categoryId === category.id) {
          apply({ table: 'expenseBudgets', kind: 'delete', id: budget.id })
        }
      }
      onDone(`Categoria ${category.name} eliminata`)
      onClose()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(undefined)
    }
  }

  return (
    <form
      onSubmit={save}
      noValidate
      aria-label={category ? `Modifica ${category.name}` : 'Nuova categoria'}
      className="flex flex-col gap-4 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200"
    >
      <TextField
        label="Nome"
        value={form.name}
        onChange={(name) => setForm((previous) => ({ ...previous, name }))}
        error={errors.name}
        autoComplete="off"
      />
      <EmojiPicker
        value={form.icon}
        onChange={(icon) => setForm((previous) => ({ ...previous, icon }))}
        error={errors.icon}
      />
      <ColorPicker
        value={form.color}
        onChange={(color) => setForm((previous) => ({ ...previous, color }))}
        error={errors.color}
      />
      <TextField
        label="Budget mensile (€, facoltativo)"
        hint={`Vale da ${monthLabel(current)} in poi; i mesi passati restano con il budget di allora. Vuoto: nessun budget.`}
        inputMode="decimal"
        autoComplete="off"
        value={form.budget}
        onChange={(budget) => setForm((previous) => ({ ...previous, budget }))}
        error={errors.budget}
      />

      {failure && <Notice kind="error">{failure}</Notice>}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy === 'save'} disabled={!!busy}>
          {category ? 'Salva' : 'Aggiungi categoria'}
        </Button>
        <Button variant="secondary" onClick={onClose} disabled={!!busy}>
          Annulla
        </Button>
        {category && !confirmDelete && (
          <Button
            variant="danger"
            className="ml-auto"
            disabled={!!busy}
            onClick={() => setConfirmDelete(true)}
          >
            Elimina categoria
          </Button>
        )}
      </div>

      {category && confirmDelete && (
        <div
          role="group"
          aria-label="Conferma eliminazione"
          className="flex flex-col gap-3 rounded-lg bg-red-50 p-3 ring-1 ring-red-200"
        >
          <p className="text-sm text-red-900">
            {`Eliminare la categoria “${category.name}”? ${deleteCategoryText(count)} Anche il suo budget viene eliminato.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              busy={busy === 'delete'}
              disabled={!!busy}
              onClick={() => void remove()}
            >
              Sì, elimina
            </Button>
            <Button
              variant="secondary"
              disabled={!!busy}
              onClick={() => setConfirmDelete(false)}
            >
              No
            </Button>
          </div>
        </div>
      )}
    </form>
  )
}
