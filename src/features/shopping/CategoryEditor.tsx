import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import { categoriesRepo } from '@/data/categoriesRepo.ts'
import type { ShoppingChange } from '@/data/shoppingRealtime.ts'
import type { ShoppingCategory } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { nextPosition } from '@/lib/shopping/ordering.ts'
import { PALETTE } from '@/lib/palette.ts'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import { categoryFormSchema } from '@/lib/validation/shoppingForms.ts'
import { ColorPicker } from '@/components/ColorPicker.tsx'
import { EmojiPicker } from '@/components/EmojiPicker.tsx'

interface CategoryEditorProps {
  householdId: string
  /** Absent: a new category. */
  category?: ShoppingCategory
  /** All the categories of the house. */
  categories: ShoppingCategory[]
  apply: (change: ShoppingChange) => void
  onClose: () => void
  /** Read by screen readers after a save or a delete. */
  onDone: (message: string) => void
}

/** A color not used yet, so a new category is easy to tell apart. */
function freeColor(categories: readonly ShoppingCategory[]): string {
  const used = new Set(categories.map((category) => category.color))
  return (PALETTE.find((color) => !used.has(color.value)) ?? PALETTE[0]!).value
}

export function CategoryEditor({
  householdId,
  category,
  categories,
  apply,
  onClose,
  onDone,
}: CategoryEditorProps) {
  const [form, setForm] = useState({
    name: category?.name ?? '',
    icon: category?.icon ?? '',
    color: category?.color ?? freeColor(categories),
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState<'save' | 'delete'>()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const set = (field: keyof typeof form) => (value: string) =>
    setForm((previous) => ({ ...previous, [field]: value }))

  async function save(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const others = categories
      .filter((other) => other.id !== category?.id)
      .map((other) => other.name)
    const parsed = categoryFormSchema(others).safeParse(form)
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setBusy('save')
    try {
      const saved = category
        ? await categoriesRepo.update(category.id, parsed.data)
        : await categoriesRepo.create({
            householdId,
            ...parsed.data,
            position: nextPosition(categories),
          })
      apply({ table: 'categories', kind: 'upsert', row: saved })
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
      await categoriesRepo.remove(category.id)
      apply({ table: 'categories', kind: 'delete', id: category.id })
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
        onChange={set('name')}
        error={errors.name}
        autoComplete="off"
      />
      <EmojiPicker
        value={form.icon}
        onChange={set('icon')}
        error={errors.icon}
      />
      <ColorPicker
        value={form.color}
        onChange={set('color')}
        error={errors.color}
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
            Eliminare la categoria “{category.name}”? Le sue voci e i suoi
            prodotti restano, in “Senza categoria”.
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
