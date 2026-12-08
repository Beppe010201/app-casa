import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import { productsRepo } from '@/data/productsRepo.ts'
import type { ShoppingChange } from '@/data/shoppingRealtime.ts'
import type { Product, ShoppingCategory } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { formatQuantity, UNIT_SUGGESTIONS } from '@/lib/shopping/quantity.ts'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import {
  productFormSchema,
  type ProductFormInput,
} from '@/lib/validation/shoppingForms.ts'

interface ProductEditorProps {
  product: Product
  products: readonly Product[]
  /** Already in the household's order. */
  categories: readonly ShoppingCategory[]
  apply: (change: ShoppingChange) => void
  onClose: () => void
  onDone: (message: string) => void
}

/** Fixes a catalog product: name, usual quantity and unit, category. */
export function ProductEditor({
  product,
  products,
  categories,
  apply,
  onClose,
  onDone,
}: ProductEditorProps) {
  const unitListId = useId()
  const categoryFieldId = useId()
  const known = categories.some((c) => c.id === product.categoryId)
  const [form, setForm] = useState<ProductFormInput>({
    name: product.name,
    quantity: formatQuantity(product.defaultQuantity),
    unit: product.defaultUnit ?? '',
    categoryId: known && product.categoryId ? product.categoryId : '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)

  const set = (field: keyof ProductFormInput) => (value: string) =>
    setForm((previous) => ({ ...previous, [field]: value }))

  async function save(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const others = products
      .filter((other) => other.id !== product.id)
      .map((other) => other.name)
    const parsed = productFormSchema(others).safeParse(form)
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setBusy(true)
    try {
      const saved = await productsRepo.update(product.id, {
        name: parsed.data.name,
        categoryId: parsed.data.categoryId,
        defaultQuantity: parsed.data.quantity,
        defaultUnit: parsed.data.unit,
      })
      apply({ table: 'products', kind: 'upsert', row: saved })
      onDone(`${saved.name} salvato`)
      onClose()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={save}
      noValidate
      aria-label={`Modifica ${product.name}`}
      className="flex flex-col gap-3 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200"
    >
      <TextField
        label="Nome"
        value={form.name}
        onChange={set('name')}
        error={errors.name}
        autoComplete="off"
      />
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label="Quantità abituale"
          value={form.quantity}
          onChange={set('quantity')}
          error={errors.quantity}
          inputMode="decimal"
          autoComplete="off"
        />
        <TextField
          label="Unità"
          value={form.unit}
          onChange={set('unit')}
          error={errors.unit}
          list={unitListId}
          autoComplete="off"
        />
        <datalist id={unitListId}>
          {UNIT_SUGGESTIONS.map((unit) => (
            <option key={unit} value={unit} />
          ))}
        </datalist>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={categoryFieldId} className="text-sm font-medium">
          Categoria abituale
        </label>
        <select
          id={categoryFieldId}
          value={form.categoryId}
          onChange={(event) => set('categoryId')(event.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
        >
          <option value="">Senza categoria</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {`${category.icon} ${category.name}`}
            </option>
          ))}
        </select>
      </div>
      <p className="text-xs text-slate-500">
        Cambia i suggerimenti futuri, non le voci già nelle liste.
      </p>
      {failure && <Notice kind="error">{failure}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy}>
          Salva
        </Button>
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Annulla
        </Button>
      </div>
    </form>
  )
}
