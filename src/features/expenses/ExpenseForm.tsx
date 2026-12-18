import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import type { ExpenseCategory, Member } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { sortCategories } from '@/lib/shopping/grouping.ts'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import {
  EXPENSE_NOTE_MAX_LENGTH,
  expenseFormSchema,
  type ExpenseFormInput,
  type ExpenseFormValues,
} from '@/lib/validation/expenseForms.ts'
import { memberLabel } from './expenseText.ts'

const selectClass =
  'min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base'

interface ExpenseFormProps {
  initial: ExpenseFormInput
  categories: readonly ExpenseCategory[]
  members: readonly Member[]
  submitLabel: string
  /** Saves; a rejection shows its message under the form. */
  onSubmit: (values: ExpenseFormValues) => Promise<void>
  onCancel: () => void
  /** Shown under the buttons (e.g. "Elimina"). */
  children?: ReactNode
}

/** Day, amount, category, who paid, note. */
export function ExpenseForm({
  initial,
  categories,
  members,
  submitLabel,
  onSubmit,
  onCancel,
  children,
}: ExpenseFormProps) {
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)
  const ids = {
    category: useId(),
    paidBy: useId(),
    note: useId(),
    noteError: useId(),
  }

  const set = (key: keyof ExpenseFormInput, value: string) =>
    setForm((previous) => ({ ...previous, [key]: value }))

  async function submit(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const parsed = expenseFormSchema.safeParse(form)
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setBusy(true)
    try {
      await onSubmit(parsed.data)
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(false)
    }
  }

  // A category deleted meanwhile (or a person no longer in the house):
  // the choice goes back to empty instead of showing an unknown id
  const categoryValue = categories.some((c) => c.id === form.categoryId)
    ? form.categoryId
    : ''
  const paidByValue = members.some((m) => m.userId === form.paidBy)
    ? form.paidBy
    : ''

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-4">
        <div className="min-w-0 flex-[1_1_10rem]">
          <TextField
            label="Giorno"
            type="date"
            value={form.spentOn}
            onChange={(value) => set('spentOn', value)}
            error={errors.spentOn}
          />
        </div>
        <div className="min-w-0 flex-[1_1_8rem]">
          <TextField
            label="Importo (€)"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={form.amount}
            onChange={(value) => set('amount', value)}
            error={errors.amount}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={ids.category} className="text-sm font-medium">
          Categoria
        </label>
        <select
          id={ids.category}
          value={categoryValue}
          onChange={(event) => set('categoryId', event.target.value)}
          className={selectClass}
        >
          <option value="">Senza categoria</option>
          {sortCategories(categories).map((category) => (
            <option key={category.id} value={category.id}>
              {`${category.icon} ${category.name}`}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={ids.paidBy} className="text-sm font-medium">
          Chi ha pagato
        </label>
        <select
          id={ids.paidBy}
          value={paidByValue}
          onChange={(event) => set('paidBy', event.target.value)}
          className={selectClass}
        >
          <option value="">—</option>
          {members.map((member) => (
            <option key={member.userId} value={member.userId}>
              {memberLabel(member)}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={ids.note} className="text-sm font-medium">
          Nota (facoltativa)
        </label>
        <textarea
          id={ids.note}
          value={form.note}
          onChange={(event) => set('note', event.target.value)}
          rows={2}
          maxLength={EXPENSE_NOTE_MAX_LENGTH * 2}
          aria-invalid={errors.note ? true : undefined}
          aria-describedby={errors.note ? ids.noteError : undefined}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
        />
        {errors.note && (
          <p id={ids.noteError} role="alert" className="text-sm text-red-700">
            {errors.note}
          </p>
        )}
      </div>

      {failure && <Notice kind="error">{failure}</Notice>}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy} disabled={busy}>
          {submitLabel}
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Annulla
        </Button>
      </div>
      {children}
    </form>
  )
}
