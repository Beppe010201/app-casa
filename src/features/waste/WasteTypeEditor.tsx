import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { ColorPicker } from '@/components/ColorPicker.tsx'
import { EmojiPicker } from '@/components/EmojiPicker.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import type { CalendarChange } from '@/data/calendarRealtime.ts'
import type { CalendarEvent, WasteType } from '@/data/types.ts'
import { wasteTypesRepo } from '@/data/wasteTypesRepo.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { PALETTE } from '@/lib/palette.ts'
import { nextPosition } from '@/lib/shopping/ordering.ts'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import { wasteTypeFormSchema } from '@/lib/validation/wasteTypeForms.ts'

interface WasteTypeEditorProps {
  householdId: string
  /** Absent: a new type. */
  wasteType?: WasteType
  wasteTypes: readonly WasteType[]
  /** All the events (the rules of this type are said before deleting it). */
  events: readonly CalendarEvent[]
  apply: (change: CalendarChange) => void
  onClose: () => void
  /** Read by screen readers after a save or a delete. */
  onDone: (message: string) => void
}

/** A color not used yet, so a new type is easy to tell apart. */
function freeColor(types: readonly WasteType[]): string {
  const used = new Set(types.map((type) => type.color))
  return (PALETTE.find((color) => !used.has(color.value)) ?? PALETTE[0]!).value
}

export function WasteTypeEditor({
  householdId,
  wasteType,
  wasteTypes,
  events,
  apply,
  onClose,
  onDone,
}: WasteTypeEditorProps) {
  const [form, setForm] = useState({
    name: wasteType?.name ?? '',
    icon: wasteType?.icon ?? '',
    color: wasteType?.color ?? freeColor(wasteTypes),
    instructions: wasteType?.instructions ?? '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState<'save' | 'delete'>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const instructionsId = useId()
  const instructionsHintId = useId()
  const instructionsErrorId = useId()
  const rules = events.filter((event) => event.wasteTypeId === wasteType?.id)

  async function save(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const others = wasteTypes
      .filter((other) => other.id !== wasteType?.id)
      .map((other) => other.name)
    const parsed = wasteTypeFormSchema(others).safeParse(form)
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setBusy('save')
    try {
      const saved = wasteType
        ? await wasteTypesRepo.update(wasteType.id, parsed.data)
        : await wasteTypesRepo.create({
            householdId,
            ...parsed.data,
            position: nextPosition(wasteTypes),
          })
      apply({ table: 'wasteTypes', kind: 'upsert', row: saved })
      // The database gives the new name and color to the collections too:
      // show them now, without waiting for the update to arrive
      for (const rule of rules) {
        apply({
          table: 'events',
          kind: 'upsert',
          row: { ...rule, title: saved.name, color: saved.color },
        })
      }
      onDone(
        wasteType
          ? `Tipo ${saved.name} salvato`
          : `Tipo ${saved.name} aggiunto`,
      )
      onClose()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(undefined)
    }
  }

  async function remove() {
    if (!wasteType) return
    setFailure(undefined)
    setBusy('delete')
    try {
      await wasteTypesRepo.remove(wasteType.id)
      apply({ table: 'wasteTypes', kind: 'delete', id: wasteType.id })
      for (const rule of rules) {
        apply({ table: 'events', kind: 'delete', id: rule.id })
      }
      onDone(`Tipo ${wasteType.name} eliminato`)
      onClose()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(undefined)
    }
  }

  const rulesText =
    rules.length === 0
      ? 'Non ha date di raccolta.'
      : rules.length === 1
        ? 'Verrà eliminata anche la sua regola di raccolta.'
        : `Verranno eliminate anche le sue ${rules.length} regole di raccolta.`

  return (
    <form
      onSubmit={save}
      noValidate
      aria-label={wasteType ? `Modifica ${wasteType.name}` : 'Nuovo tipo'}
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
      <div className="flex flex-col gap-1">
        <label htmlFor={instructionsId} className="text-sm font-medium">
          Istruzioni
        </label>
        <p id={instructionsHintId} className="text-sm text-slate-600">
          Cosa va in questo tipo e cosa no, come prepararlo (facoltativo)
        </p>
        <textarea
          id={instructionsId}
          value={form.instructions}
          onChange={(event) => {
            const instructions = event.target.value
            setForm((previous) => ({ ...previous, instructions }))
          }}
          rows={4}
          aria-invalid={errors.instructions ? true : undefined}
          aria-describedby={
            errors.instructions
              ? `${instructionsHintId} ${instructionsErrorId}`
              : instructionsHintId
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
        />
        {errors.instructions && (
          <p
            id={instructionsErrorId}
            role="alert"
            className="text-sm text-red-700"
          >
            {errors.instructions}
          </p>
        )}
      </div>

      {failure && <Notice kind="error">{failure}</Notice>}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy === 'save'} disabled={!!busy}>
          {wasteType ? 'Salva' : 'Aggiungi tipo'}
        </Button>
        <Button variant="secondary" onClick={onClose} disabled={!!busy}>
          Annulla
        </Button>
        {wasteType && !confirmDelete && (
          <Button
            variant="danger"
            className="ml-auto"
            disabled={!!busy}
            onClick={() => setConfirmDelete(true)}
          >
            Elimina tipo
          </Button>
        )}
      </div>

      {wasteType && confirmDelete && (
        <div
          role="group"
          aria-label="Conferma eliminazione"
          className="flex flex-col gap-3 rounded-lg bg-red-50 p-3 ring-1 ring-red-200"
        >
          <p className="text-sm text-red-900">
            Eliminare il tipo “{wasteType.name}”? {rulesText}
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
