import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { ColorPicker } from '@/components/ColorPicker.tsx'
import { EmojiPicker } from '@/components/EmojiPicker.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import type { CalendarChange } from '@/data/calendarRealtime.ts'
import { calendarsRepo } from '@/data/calendarsRepo.ts'
import type { Calendar, CalendarVisibility } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { PALETTE } from '@/lib/palette.ts'
import { nextPosition } from '@/lib/shopping/ordering.ts'
import { calendarFormSchema } from '@/lib/validation/calendarForms.ts'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import {
  calendarDeleteText,
  type CalendarDeleteCounts,
} from './calendarDelete.ts'

interface CalendarEditorProps {
  householdId: string
  /** Absent: a new calendar. */
  calendar?: Calendar
  /** All the calendars the person sees. */
  calendars: Calendar[]
  /** What deleting it does to its events (said before deleting it). */
  deleteCounts: CalendarDeleteCounts
  apply: (change: CalendarChange) => void
  onClose: () => void
  /** After a delete: the events moved or deleted by the database are read again. */
  onDeleted?: () => void
  /** Read by screen readers after a save or a delete. */
  onDone: (message: string) => void
}

/** A color not used yet, so a new calendar is easy to tell apart. */
function freeColor(calendars: readonly Calendar[]): string {
  const used = new Set(calendars.map((calendar) => calendar.color))
  return (PALETTE.find((color) => !used.has(color.value)) ?? PALETTE[0]!).value
}

const VISIBILITY: { value: CalendarVisibility; label: string; hint: string }[] =
  [
    {
      value: 'shared',
      label: 'Condiviso',
      hint: 'Lo vedono e lo modificano tutti in casa',
    },
    {
      value: 'private',
      label: 'Personale',
      hint: 'Lo vedi solo tu',
    },
  ]

export function CalendarEditor({
  householdId,
  calendar,
  calendars,
  deleteCounts,
  apply,
  onClose,
  onDeleted,
  onDone,
}: CalendarEditorProps) {
  const [form, setForm] = useState({
    name: calendar?.name ?? '',
    icon: calendar?.icon ?? '',
    color: calendar?.color ?? freeColor(calendars),
    visibility: calendar?.visibility ?? ('shared' as CalendarVisibility),
    trackDone: calendar?.trackDone ?? false,
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState<'save' | 'delete'>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const visibilityId = useId()
  const trackDoneId = useId()
  const trackDoneHintId = useId()

  // The Differenziata calendar: always shared, never deleted from here
  const waste = calendar?.kind === 'waste'
  const becomesPrivate =
    calendar?.visibility === 'shared' && form.visibility === 'private'

  async function save(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const others = calendars
      .filter((other) => other.id !== calendar?.id)
      .map((other) => other.name)
    const parsed = calendarFormSchema(others).safeParse(form)
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setBusy('save')
    try {
      const saved = calendar
        ? await calendarsRepo.update(calendar.id, parsed.data)
        : await calendarsRepo.create({
            householdId,
            ...parsed.data,
            position: nextPosition(calendars),
          })
      apply({ table: 'calendars', kind: 'upsert', row: saved })
      onDone(
        calendar
          ? `Calendario ${saved.name} salvato`
          : `Calendario ${saved.name} aggiunto`,
      )
      onClose()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(undefined)
    }
  }

  async function remove() {
    if (!calendar) return
    setFailure(undefined)
    setBusy('delete')
    try {
      await calendarsRepo.remove(calendar.id)
      apply({ table: 'calendars', kind: 'delete', id: calendar.id })
      onDeleted?.()
      onDone(`Calendario ${calendar.name} eliminato`)
      onClose()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(undefined)
    }
  }

  const eventsText = calendarDeleteText(deleteCounts)

  return (
    <form
      onSubmit={save}
      noValidate
      aria-label={calendar ? `Modifica ${calendar.name}` : 'Nuovo calendario'}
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
        firstGroup="calendar"
      />
      <ColorPicker
        value={form.color}
        onChange={(color) => setForm((previous) => ({ ...previous, color }))}
        error={errors.color}
      />

      {waste ? (
        <p className="text-sm text-slate-600">
          Il calendario della raccolta differenziata: condiviso con tutta la
          casa. I tipi di rifiuto e le date si gestiscono nella sezione
          Differenziata.
        </p>
      ) : (
        <fieldset
          aria-labelledby={visibilityId}
          className="flex flex-col gap-2"
        >
          <legend id={visibilityId} className="text-sm font-medium">
            Chi lo vede
          </legend>
          {VISIBILITY.map((option) => (
            <label
              key={option.value}
              className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-white"
            >
              <input
                type="radio"
                name={visibilityId}
                value={option.value}
                checked={form.visibility === option.value}
                onChange={() =>
                  setForm((previous) => ({
                    ...previous,
                    visibility: option.value,
                  }))
                }
                className="mt-1 size-5 shrink-0 accent-teal-700"
              />
              <span className="flex min-w-0 flex-col">
                <span>{option.label}</span>
                <span className="text-sm text-slate-600">{option.hint}</span>
              </span>
            </label>
          ))}
          {becomesPrivate && (
            <p role="status" className="text-sm text-amber-800">
              L’altra persona non vedrà più questo calendario né i suoi eventi.
            </p>
          )}
        </fieldset>
      )}

      <label
        htmlFor={trackDoneId}
        className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-white"
      >
        <input
          id={trackDoneId}
          type="checkbox"
          checked={form.trackDone}
          aria-describedby={trackDoneHintId}
          onChange={(event) => {
            const trackDone = event.target.checked
            setForm((previous) => ({ ...previous, trackDone }))
          }}
          className="mt-1 size-5 shrink-0 accent-teal-700"
        />
        <span className="flex min-w-0 flex-col">
          <span>Eventi da spuntare</span>
          <span id={trackDoneHintId} className="text-sm text-slate-600">
            Ogni evento ha la casella “Fatto” (es. faccende, manutenzioni)
          </span>
        </span>
      </label>

      {failure && <Notice kind="error">{failure}</Notice>}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy === 'save'} disabled={!!busy}>
          {calendar ? 'Salva' : 'Aggiungi calendario'}
        </Button>
        <Button variant="secondary" onClick={onClose} disabled={!!busy}>
          Annulla
        </Button>
        {calendar && !waste && !confirmDelete && (
          <Button
            variant="danger"
            className="ml-auto"
            disabled={!!busy}
            onClick={() => setConfirmDelete(true)}
          >
            Elimina calendario
          </Button>
        )}
      </div>

      {calendar && confirmDelete && (
        <div
          role="group"
          aria-label="Conferma eliminazione"
          className="flex flex-col gap-3 rounded-lg bg-red-50 p-3 ring-1 ring-red-200"
        >
          <p className="text-sm text-red-900">
            Eliminare il calendario “{calendar.name}”? {eventsText}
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
