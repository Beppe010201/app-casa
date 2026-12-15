import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import type {
  FieldDefinition,
  ListItem,
  ShoppingCategory,
} from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { CustomFieldInputs } from '@/features/fields/CustomFieldInputs.tsx'
import {
  inputsFromValues,
  parseFieldInputs,
  type FieldInputs,
} from '@/lib/fields/fields.ts'
import { formatQuantity, UNIT_SUGGESTIONS } from '@/lib/shopping/quantity.ts'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import {
  itemFormSchema,
  type ItemFormInput,
} from '@/lib/validation/shoppingForms.ts'
import type { ShoppingActions } from './shoppingActions.ts'

interface ItemEditorProps {
  item: ListItem
  /** Already in the household's order. */
  categories: ShoppingCategory[]
  /** Custom fields of the list, in order. */
  fields?: readonly FieldDefinition[]
  actions: ShoppingActions
  onClose: () => void
}

/** Changes name, quantity, unit, category and note of an item, or deletes it. */
export function ItemEditor({
  item,
  categories,
  fields = [],
  actions,
  onClose,
}: ItemEditorProps) {
  const unitListId = useId()
  const categoryFieldId = useId()
  const known = categories.some((category) => category.id === item.categoryId)
  const [form, setForm] = useState<ItemFormInput>({
    name: item.name,
    quantity: formatQuantity(item.quantity),
    unit: item.unit ?? '',
    categoryId: known && item.categoryId ? item.categoryId : '',
    note: item.note ?? '',
  })
  const [fieldInputs, setFieldInputs] = useState<FieldInputs>(() =>
    inputsFromValues(fields, item.customFields),
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [customErrors, setCustomErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState<'save' | 'delete'>()

  const set = (field: keyof ItemFormInput) => (value: string) =>
    setForm((previous) => ({ ...previous, [field]: value }))

  async function save(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const parsed = itemFormSchema.safeParse(form)
    const custom = parseFieldInputs(fields, fieldInputs)
    setErrors(parsed.success ? {} : fieldErrors(parsed.error))
    setCustomErrors(custom.ok ? {} : custom.errors)
    if (!parsed.success || !custom.ok) return
    setBusy('save')
    try {
      await actions.updateItem(item, {
        ...parsed.data,
        customFields: custom.values,
      })
      onClose()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(undefined)
    }
  }

  async function remove() {
    setFailure(undefined)
    setBusy('delete')
    try {
      await actions.removeItem(item)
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
      aria-label={`Modifica ${item.name}`}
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
          label="Quantità"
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
          Categoria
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
      <TextField
        label="Nota"
        value={form.note}
        onChange={set('note')}
        error={errors.note}
        autoComplete="off"
      />
      <CustomFieldInputs
        fields={fields}
        inputs={fieldInputs}
        onChange={setFieldInputs}
        errors={customErrors}
      />
      {failure && <Notice kind="error">{failure}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy === 'save'} disabled={!!busy}>
          Salva
        </Button>
        <Button variant="secondary" onClick={onClose} disabled={!!busy}>
          Annulla
        </Button>
        <Button
          variant="danger"
          className="ml-auto"
          busy={busy === 'delete'}
          disabled={!!busy}
          onClick={() => void remove()}
        >
          Elimina voce
        </Button>
      </div>
    </form>
  )
}
