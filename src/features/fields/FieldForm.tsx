import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import {
  fieldDefinitionsRepo,
  type FieldOwner,
} from '@/data/fieldDefinitionsRepo.ts'
import type { FieldDefinition } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import {
  editFieldForm,
  newFieldForm,
  parseFieldForm,
  specFromForm,
  type FieldFormState,
} from '@/lib/fields/fieldForm.ts'
import {
  FIELD_TYPE_LABELS,
  FIELD_TYPES,
  isChoiceType,
  type FieldType,
} from '@/lib/fields/fields.ts'
import { nextPosition } from '@/lib/shopping/ordering.ts'
import type { FieldChange } from './fieldChange.ts'

interface FieldFormProps {
  householdId: string
  owner: FieldOwner
  /** Absent: a new field. */
  field?: FieldDefinition
  /** The fields of the same calendar or list. */
  fields: readonly FieldDefinition[]
  /** Where the values are, e.g. "negli eventi" or "nelle voci". */
  valuesOf: string
  apply: (change: FieldChange) => void
  onClose: () => void
  /** Read by screen readers after a save or a delete. */
  onDone: (message: string) => void
}

const selectClass =
  'min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base disabled:bg-slate-100 disabled:text-slate-600'

/** Name, type, choices or unit, "required" of one custom field. */
export function FieldForm({
  householdId,
  owner,
  field,
  fields,
  valuesOf,
  apply,
  onClose,
  onDone,
}: FieldFormProps) {
  const [form, setForm] = useState<FieldFormState>(() =>
    field ? editFieldForm(field) : newFieldForm(),
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState<'save' | 'delete'>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const ids = {
    type: useId(),
    typeHint: useId(),
    choices: useId(),
    choicesHint: useId(),
    choicesError: useId(),
    required: useId(),
  }
  const set = <K extends keyof FieldFormState>(
    key: K,
    value: FieldFormState[K],
  ) => setForm((previous) => ({ ...previous, [key]: value }))

  async function save(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const others = fields
      .filter((other) => other.id !== field?.id)
      .map((other) => other.label)
    const result = parseFieldForm(form, others)
    if (!result.ok) {
      setErrors(result.errors)
      return
    }
    setErrors({})
    setBusy('save')
    try {
      const saved = field
        ? await fieldDefinitionsRepo.update(field.id, {
            label: result.label,
            options: result.options,
            required: result.required,
          })
        : await fieldDefinitionsRepo.create({
            householdId,
            owner,
            spec: specFromForm(
              result,
              form.type,
              fields.map((other) => other.key),
            ),
            position: nextPosition(fields),
          })
      apply({ table: 'fields', kind: 'upsert', row: saved })
      onDone(
        field
          ? `Campo ${saved.label} salvato`
          : `Campo ${saved.label} aggiunto`,
      )
      onClose()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(undefined)
    }
  }

  async function remove() {
    if (!field) return
    setFailure(undefined)
    setBusy('delete')
    try {
      await fieldDefinitionsRepo.remove(field.id)
      apply({ table: 'fields', kind: 'delete', id: field.id })
      onDone(`Campo ${field.label} eliminato`)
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
      aria-label={field ? `Modifica ${field.label}` : 'Nuovo campo'}
      className="flex flex-col gap-4 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200"
    >
      <TextField
        label="Nome"
        value={form.label}
        onChange={(value) => set('label', value)}
        error={errors.label}
        autoComplete="off"
      />

      <div className="flex flex-col gap-1">
        <label htmlFor={ids.type} className="text-sm font-medium">
          Tipo
        </label>
        <select
          id={ids.type}
          value={form.type}
          disabled={!!field}
          aria-describedby={field ? ids.typeHint : undefined}
          onChange={(event) => set('type', event.target.value as FieldType)}
          className={selectClass}
        >
          {FIELD_TYPES.map((type) => (
            <option key={type} value={type}>
              {FIELD_TYPE_LABELS[type]}
            </option>
          ))}
        </select>
        {field && (
          <p id={ids.typeHint} className="text-xs text-slate-500">
            Il tipo non si cambia dopo la creazione.
          </p>
        )}
      </div>

      {isChoiceType(form.type) && (
        <div className="flex flex-col gap-1">
          <label htmlFor={ids.choices} className="text-sm font-medium">
            Scelte, una per riga
          </label>
          <textarea
            id={ids.choices}
            value={form.choices}
            onChange={(event) => set('choices', event.target.value)}
            rows={4}
            aria-invalid={errors.choices ? true : undefined}
            aria-describedby={[
              field ? ids.choicesHint : '',
              errors.choices ? ids.choicesError : '',
            ]
              .filter(Boolean)
              .join(' ')}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
          />
          {field && (
            <p id={ids.choicesHint} className="text-xs text-slate-500">
              Se togli o cambi una scelta, sparisce dove era stata scelta.
            </p>
          )}
          {errors.choices && (
            <p
              id={ids.choicesError}
              role="alert"
              className="text-sm text-red-700"
            >
              {errors.choices}
            </p>
          )}
        </div>
      )}

      {form.type === 'number' && (
        <TextField
          label="Unità (facoltativa)"
          hint="Per esempio €, km, kg"
          value={form.unit}
          onChange={(value) => set('unit', value)}
          error={errors.unit}
          autoComplete="off"
        />
      )}

      <label
        htmlFor={ids.required}
        className="flex min-h-11 cursor-pointer items-center gap-3 self-start rounded-lg px-1"
      >
        <input
          id={ids.required}
          type="checkbox"
          checked={form.required}
          onChange={(event) => set('required', event.target.checked)}
          className="size-5 shrink-0 accent-teal-700"
        />
        Obbligatorio
      </label>

      {failure && <Notice kind="error">{failure}</Notice>}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy === 'save'} disabled={!!busy}>
          {field ? 'Salva' : 'Aggiungi campo'}
        </Button>
        <Button variant="secondary" onClick={onClose} disabled={!!busy}>
          Annulla
        </Button>
        {field && !confirmDelete && (
          <Button
            variant="danger"
            className="ml-auto"
            disabled={!!busy}
            onClick={() => setConfirmDelete(true)}
          >
            Elimina campo
          </Button>
        )}
      </div>

      {field && confirmDelete && (
        <div
          role="group"
          aria-label="Conferma eliminazione"
          className="flex flex-col gap-3 rounded-lg bg-red-50 p-3 ring-1 ring-red-200"
        >
          <p className="text-sm text-red-900">
            Eliminare il campo “{field.label}”? I valori già scritti {valuesOf}{' '}
            spariscono.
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
