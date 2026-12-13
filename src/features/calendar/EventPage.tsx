import { useState, type FormEvent } from 'react'
import { hashOf } from '@/app/routes.ts'
import { navigate } from '@/app/useRoute.ts'
import { Button } from '@/components/Button.tsx'
import { colorBackground } from '@/components/colorClasses.ts'
import { Notice } from '@/components/Notice.tsx'
import { OnlineOnly } from '@/components/OnlineOnly.tsx'
import type { CalendarChange } from '@/data/calendarRealtime.ts'
import type { Calendar, CalendarEvent, Member } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { describeRRule } from '@/lib/recurrence/describe.ts'
import { seriesStartDate, type Timing } from '@/lib/recurrence/expand.ts'
import type { LocalDate } from '@/lib/recurrence/localDate.ts'
import { instantToZoned, todayIn } from '@/lib/recurrence/zoned.ts'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import {
  parseEventForm,
  type EventFormState,
  type EventFormValues,
} from '@/lib/validation/eventForms.ts'
import {
  createEvent,
  deleteEvent,
  onlyTimingChanged,
  restoreOccurrence,
  saveEvent,
  type Scope,
} from './eventActions.ts'
import { EventForm } from './EventForm.tsx'
import { editEventForm, newEventForm } from './eventFormState.ts'
import { occurrenceSpan, shortDay } from './format.ts'
import { lastView } from './lastView.ts'
import {
  findOccurrence,
  type CalendarRows,
  type ShownOccurrence,
} from './occurrences.ts'

function BackLink() {
  return (
    <a
      href={hashOf(lastView())}
      className="self-start text-sm text-teal-800 underline underline-offset-2"
    >
      ‹ Calendario
    </a>
  )
}

function NoCalendars() {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-slate-600">
        Non c’è ancora nessun calendario: creane uno per aggiungere eventi.
      </p>
      <a
        href={hashOf({ name: 'calendars' })}
        className="self-start text-teal-800 underline underline-offset-2"
      >
        Vai a Impostazioni → Calendari
      </a>
    </div>
  )
}

// ---------------------------------------------------------------------------
// New event
// ---------------------------------------------------------------------------

interface NewEventPageProps {
  householdId: string
  date: LocalDate | null
  calendars: Calendar[]
  apply: (change: CalendarChange) => void
}

export function NewEventPage({
  householdId,
  date,
  calendars,
  apply,
}: NewEventPageProps) {
  const [form, setForm] = useState(() =>
    newEventForm(date ?? todayIn(), calendars),
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)

  if (calendars.length === 0) return <NoCalendars />

  async function save(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const parsed = parseEventForm(form)
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setBusy(true)
    try {
      const changes = await createEvent(householdId, parsed.data)
      changes.forEach(apply)
      const created = changes[0]
      navigate(
        created?.table === 'events' && created.kind === 'upsert'
          ? { name: 'event', eventId: created.row.id, key: null }
          : lastView(),
        { replace: true },
      )
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <BackLink />
      <OnlineOnly what="creare eventi">
        <form
          onSubmit={save}
          noValidate
          aria-label="Nuovo evento"
          className="flex flex-col gap-4"
        >
          <EventForm
            form={form}
            onChange={setForm}
            errors={errors}
            calendars={calendars}
          />
          {failure && <Notice kind="error">{failure}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" busy={busy}>
              Aggiungi evento
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => navigate(lastView(), { replace: true })}
            >
              Annulla
            </Button>
          </div>
        </form>
      </OnlineOnly>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Existing event: one occurrence
// ---------------------------------------------------------------------------

interface EventPageProps {
  householdId: string
  eventId: string
  /** Occurrence opened; null = the first one. */
  occurrenceKey: LocalDate | null
  rows: CalendarRows
  members: readonly Member[]
  apply: (change: CalendarChange) => void
  onToggleDone: (occurrence: ShownOccurrence, done: boolean) => void
}

export function EventPage(props: EventPageProps) {
  const event = props.rows.events.find((e) => e.id === props.eventId)
  if (!event) {
    return (
      <div className="flex flex-col gap-3">
        <BackLink />
        <p className="text-slate-600">
          Questo evento non esiste più: forse è stato eliminato.
        </p>
      </div>
    )
  }
  const key =
    props.occurrenceKey ??
    seriesStartDate({ id: event.id, timing: event.timing, rrule: event.rrule })
  const occurrence = findOccurrence(props.rows, event.id, key)
  if (!occurrence) {
    return (
      <div className="flex flex-col gap-3">
        <BackLink />
        <p className="text-slate-600">
          Questa ripetizione dell’evento non c’è più: forse è stata annullata o
          la serie è cambiata.
        </p>
      </div>
    )
  }
  return (
    // A fresh page state for each occurrence
    <OccurrencePage
      key={`${event.id}/${key}`}
      {...props}
      event={event}
      occurrence={occurrence}
    />
  )
}

/** Timing of an occurrence as stored (to fill the form). */
function occurrenceTiming(occurrence: ShownOccurrence): Timing {
  if (occurrence.allDay) {
    return {
      allDay: true,
      startDate: occurrence.startDate,
      endDate: occurrence.endDate,
    }
  }
  const timezone = occurrence.event.timing.allDay
    ? 'Europe/Rome'
    : occurrence.event.timing.timezone
  return {
    allDay: false,
    startAt: occurrence.startAt!.toISOString(),
    endAt: occurrence.endAt!.toISOString(),
    timezone,
  }
}

type Mode =
  | { kind: 'view' }
  | { kind: 'edit' }
  | { kind: 'chooseSave'; values: EventFormValues }
  | { kind: 'chooseDelete' }

interface OccurrencePageProps extends EventPageProps {
  event: CalendarEvent
  occurrence: ShownOccurrence
}

function OccurrencePage({
  householdId,
  rows,
  members,
  apply,
  onToggleDone,
  event,
  occurrence,
}: OccurrencePageProps) {
  const [mode, setMode] = useState<Mode>({ kind: 'view' })
  const shown = occurrenceTiming(occurrence)
  const [form, setForm] = useState<EventFormState>(() =>
    editEventForm(event, shown),
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)
  const { calendar } = occurrence
  const repeating = event.rrule !== null
  const opened = { key: occurrence.key, timing: shown }

  async function run(work: () => Promise<CalendarChange[]>, after: () => void) {
    setFailure(undefined)
    setBusy(true)
    try {
      const changes = await work()
      changes.forEach(apply)
      after()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(false)
    }
  }

  function submit(submitted: FormEvent) {
    submitted.preventDefault()
    const parsed = parseEventForm(form)
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    if (repeating) setMode({ kind: 'chooseSave', values: parsed.data })
    else void save(parsed.data, 'all')
  }

  function save(values: EventFormValues, scope: Scope) {
    return run(
      () =>
        saveEvent({
          householdId,
          event,
          opened,
          values,
          scope,
          exceptions: rows.exceptions,
          statuses: rows.statuses,
        }),
      () => {
        // Same occurrence still there: stay on it; otherwise (new series,
        // new single event, series moved) back to the calendar
        const stays =
          !repeating ||
          (scope === 'only' &&
            onlyTimingChanged(event, { ...values, rrule: event.rrule }))
        if (stays) {
          setMode({ kind: 'view' })
          setBusy(false)
        } else {
          navigate(lastView(), { replace: true })
        }
      },
    )
  }

  function remove(scope: Scope) {
    return run(
      () => deleteEvent({ householdId, event, opened, scope }),
      () => navigate(lastView(), { replace: true }),
    )
  }

  const movedException = rows.exceptions.find(
    (exception) =>
      exception.eventId === event.id &&
      exception.occurrenceKey === occurrence.key &&
      exception.action === 'moved',
  )

  if (mode.kind === 'edit' || mode.kind === 'chooseSave') {
    const repeatChanged =
      mode.kind === 'chooseSave' && mode.values.rrule !== event.rrule
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <OnlineOnly what="modificare gli eventi">
          <form
            onSubmit={submit}
            noValidate
            aria-label={`Modifica ${event.title}`}
            className="flex flex-col gap-4"
          >
            <EventForm
              form={form}
              onChange={setForm}
              errors={errors}
              calendars={rows.calendars}
            />
            {failure && <Notice kind="error">{failure}</Notice>}
            {mode.kind === 'chooseSave' ? (
              <ScopeChoice
                question="Quali ripetizioni vuoi modificare?"
                allowOnly={!repeatChanged}
                busy={busy}
                onChoose={(scope) => void save(mode.values, scope)}
                onCancel={() => setMode({ kind: 'edit' })}
              />
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button type="submit" busy={busy}>
                  Salva
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setForm(editEventForm(event, shown))
                    setErrors({})
                    setMode({ kind: 'view' })
                  }}
                >
                  Annulla
                </Button>
              </div>
            )}
          </form>
        </OnlineOnly>
      </div>
    )
  }

  const doneBy = occurrence.status?.done
    ? members.find((member) => member.userId === occurrence.status?.doneBy)
    : undefined
  const doneAt =
    occurrence.status?.done && occurrence.status.doneAt
      ? instantToZoned(occurrence.status.doneAt)
      : null

  return (
    <div className="flex flex-col gap-4">
      <BackLink />
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold wrap-break-word">{event.title}</h2>
        <p className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
          <span
            aria-hidden="true"
            className={`size-3 shrink-0 rounded-full ${colorBackground(occurrence.color)}`}
          />
          <span>
            <span aria-hidden="true">{calendar.icon} </span>
            {calendar.name}
            {calendar.visibility === 'private' && ' (personale)'}
          </span>
        </p>
      </div>

      <dl className="flex flex-col gap-2">
        <div>
          <dt className="text-sm font-medium text-slate-600">Quando</dt>
          <dd className="first-letter:uppercase">
            {occurrenceSpan(occurrence)}
          </dd>
        </div>
        {event.rrule && (
          <div>
            <dt className="text-sm font-medium text-slate-600">Si ripete</dt>
            <dd>
              {describeRRule(
                event.rrule,
                seriesStartDate({
                  id: event.id,
                  timing: event.timing,
                  rrule: event.rrule,
                }),
              )}
            </dd>
          </div>
        )}
        {occurrence.moved && (
          <div>
            <dt className="text-sm font-medium text-slate-600">Spostato</dt>
            <dd>Questa volta, invece di {shortDay(occurrence.key)}</dd>
          </div>
        )}
        {event.description && (
          <div>
            <dt className="text-sm font-medium text-slate-600">Descrizione</dt>
            <dd className="whitespace-pre-wrap wrap-break-word">
              {event.description}
            </dd>
          </div>
        )}
      </dl>

      {calendar.trackDone && (
        <div className="flex flex-col gap-1 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={occurrence.status?.done ?? false}
              onChange={(change) =>
                onToggleDone(occurrence, change.target.checked)
              }
              className="size-5 shrink-0 accent-teal-700"
            />
            <span className="font-medium">Fatto</span>
          </label>
          {doneAt && (
            <p className="text-sm text-slate-600">
              {`Segnato da ${doneBy?.displayName ?? 'qualcuno'}, ${shortDay(doneAt.date)} alle ${doneAt.time}`}
            </p>
          )}
        </div>
      )}

      {failure && <Notice kind="error">{failure}</Notice>}

      <OnlineOnly what="modificare o eliminare gli eventi">
        {mode.kind === 'chooseDelete' ? (
          repeating ? (
            <ScopeChoice
              question="Quali ripetizioni vuoi eliminare?"
              allowOnly
              danger
              busy={busy}
              onChoose={(scope) => void remove(scope)}
              onCancel={() => setMode({ kind: 'view' })}
            />
          ) : (
            <div
              role="group"
              aria-label="Conferma eliminazione"
              className="flex flex-col gap-3 rounded-lg bg-red-50 p-3 ring-1 ring-red-200"
            >
              <p className="text-sm text-red-900">
                Eliminare l’evento “{event.title}”?
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="danger"
                  busy={busy}
                  onClick={() => void remove('all')}
                >
                  Sì, elimina
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setMode({ kind: 'view' })}
                >
                  No
                </Button>
              </div>
            </div>
          )
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setMode({ kind: 'edit' })}>Modifica</Button>
            {movedException && (
              <Button
                variant="secondary"
                busy={busy}
                onClick={() =>
                  void run(
                    () => restoreOccurrence(movedException),
                    () => setBusy(false),
                  )
                }
              >
                Rimetti all’orario della serie
              </Button>
            )}
            <Button
              variant="danger"
              className="ml-auto"
              disabled={busy}
              onClick={() => setMode({ kind: 'chooseDelete' })}
            >
              Elimina
            </Button>
          </div>
        )}
      </OnlineOnly>
    </div>
  )
}

interface ScopeChoiceProps {
  question: string
  /** "Solo questa volta" makes no sense when the repetition changed. */
  allowOnly: boolean
  danger?: boolean
  busy: boolean
  onChoose: (scope: Scope) => void
  onCancel: () => void
}

/** "Solo questa volta / Questa e le successive / Tutte". */
function ScopeChoice({
  question,
  allowOnly,
  danger = false,
  busy,
  onChoose,
  onCancel,
}: ScopeChoiceProps) {
  const variant = danger ? 'danger' : 'primary'
  // "Attendi…" on the button pressed, not always on the first one
  const [chosen, setChosen] = useState<Scope>()
  const choose = (scope: Scope) => {
    setChosen(scope)
    onChoose(scope)
  }
  const button = (scope: Scope, label: string) => (
    <Button
      variant={variant}
      busy={busy && chosen === scope}
      disabled={busy}
      onClick={() => choose(scope)}
    >
      {label}
    </Button>
  )
  return (
    <div
      role="group"
      aria-label={question}
      className={`flex flex-col gap-3 rounded-lg p-3 ring-1 ${
        danger ? 'bg-red-50 ring-red-200' : 'bg-slate-50 ring-slate-200'
      }`}
    >
      <p className="text-sm font-medium">{question}</p>
      {!allowOnly && (
        <p className="text-sm text-slate-600">
          Hai cambiato la ripetizione: vale per questa e le successive, oppure
          per tutte.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {allowOnly && button('only', 'Solo questa volta')}
        {button('following', 'Questa e le successive')}
        {button('all', 'Tutte')}
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          Annulla
        </Button>
      </div>
    </div>
  )
}
