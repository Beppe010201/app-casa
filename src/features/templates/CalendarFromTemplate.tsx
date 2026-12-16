import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import type { CalendarChange } from '@/data/calendarRealtime.ts'
import { calendarTemplatesRepo } from '@/data/templatesRepo.ts'
import type { Calendar, CalendarVisibility } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { nextPosition } from '@/lib/shopping/ordering.ts'
import { calendarFormSchema } from '@/lib/validation/calendarForms.ts'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import { createCalendarFromTemplate } from './fromTemplate.ts'
import { useTemplates } from './useTemplates.ts'

interface CalendarFromTemplateProps {
  householdId: string
  calendars: Calendar[]
  apply: (change: CalendarChange) => void
  onClose: () => void
  /** Read by screen readers after the calendar is made. */
  onDone: (message: string) => void
}

/** "Nuovo calendario da modello": template, name and who sees it. */
export function CalendarFromTemplate({
  householdId,
  calendars,
  apply,
  onClose,
  onDone,
}: CalendarFromTemplateProps) {
  const { templates, loadError, reload } = useTemplates(
    calendarTemplatesRepo,
    householdId,
  )
  const [templateId, setTemplateId] = useState('')
  const [name, setName] = useState('')
  const [visibility, setVisibility] = useState<CalendarVisibility>('shared')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)
  const templateField = useId()
  const visibilityField = useId()

  const choices = (templates ?? [])
    .filter((template) => template.content !== null)
    .sort((a, b) => a.name.localeCompare(b.name, 'it'))
  const chosen = choices.find((template) => template.id === templateId)

  async function save(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    if (!chosen?.content) {
      setErrors({ template: 'Scegli un modello' })
      return
    }
    const { content } = chosen
    const parsed = calendarFormSchema(
      calendars.map((calendar) => calendar.name),
    ).safeParse({
      name,
      icon: content.calendar.icon,
      color: content.calendar.color,
      visibility,
      trackDone: content.calendar.trackDone,
    })
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setBusy(true)
    try {
      const changes = await createCalendarFromTemplate({
        householdId,
        templateId: chosen.id,
        content,
        name: parsed.data.name,
        visibility: parsed.data.visibility,
        position: nextPosition(calendars),
      })
      changes.forEach(apply)
      onDone(`Calendario ${parsed.data.name} aggiunto`)
      onClose()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(false)
    }
  }

  const frame =
    'flex flex-col gap-4 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200'

  if (loadError) {
    return (
      <div className={frame}>
        <Notice kind="error">{`Modelli non caricati. ${loadError}`}</Notice>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={reload}>
            Riprova
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Annulla
          </Button>
        </div>
      </div>
    )
  }
  if (templates === null) return null
  if (choices.length === 0) {
    return (
      <div className={frame}>
        <p className="text-slate-600">
          Non c’è nessun modello di calendario: lo crei con “Salva come modello”
          modificando un calendario.
        </p>
        <Button variant="secondary" className="self-start" onClick={onClose}>
          Chiudi
        </Button>
      </div>
    )
  }

  return (
    <form
      onSubmit={save}
      noValidate
      aria-label="Nuovo calendario da modello"
      className={frame}
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={templateField} className="font-medium">
          Modello
        </label>
        <select
          id={templateField}
          value={templateId}
          aria-invalid={errors.template ? true : undefined}
          onChange={(change) => {
            const id = change.target.value
            setTemplateId(id)
            // The name of the template, if the name is still empty
            const template = choices.find((t) => t.id === id)
            if (template && name.trim() === '') setName(template.name)
          }}
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-3"
        >
          <option value="">Scegli…</option>
          {choices.map((template) => (
            <option key={template.id} value={template.id}>
              {`${template.content!.calendar.icon} ${template.name}`}
            </option>
          ))}
        </select>
        {errors.template && (
          <p className="text-sm text-red-700">{errors.template}</p>
        )}
        {chosen?.content && (
          <p className="text-sm text-slate-600">
            {chosen.content.fields.length === 0
              ? 'Senza campi personalizzati.'
              : `Campi: ${chosen.content.fields.map((field) => field.label).join(', ')}.`}
          </p>
        )}
      </div>
      <TextField
        label="Nome"
        value={name}
        onChange={setName}
        error={errors.name}
        autoComplete="off"
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={visibilityField} className="font-medium">
          Chi lo vede
        </label>
        <select
          id={visibilityField}
          value={visibility}
          onChange={(change) =>
            setVisibility(change.target.value as CalendarVisibility)
          }
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-3"
        >
          <option value="shared">Condiviso: tutti in casa</option>
          <option value="private">Personale: solo tu</option>
        </select>
      </div>
      {failure && <Notice kind="error">{failure}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy}>
          Crea calendario
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          Annulla
        </Button>
      </div>
    </form>
  )
}
