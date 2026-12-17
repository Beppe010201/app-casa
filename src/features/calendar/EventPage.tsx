import { useState, type FormEvent } from 'react'
import { hashOf } from '@/app/routes.ts'
import { navigate } from '@/app/useRoute.ts'
import { Button } from '@/components/Button.tsx'
import { colorBackground } from '@/components/colorClasses.ts'
import { Notice } from '@/components/Notice.tsx'
import { OnlineOnly } from '@/components/OnlineOnly.tsx'
import type { CalendarChange } from '@/data/calendarRealtime.ts'
import type {
  Calendar,
  CalendarEvent,
  FieldDefinition,
  Member,
  ProjectSection,
  SectionItem,
  WasteType,
} from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { CustomFieldRows } from '@/features/fields/CustomFieldValues.tsx'
import { calendarFields } from '@/features/fields/fieldsOf.ts'
import { ProjectSections } from '@/features/projects/ProjectSections.tsx'
import { eventTemplatesRepo } from '@/data/templatesRepo.ts'
import { TemplateActions } from '@/features/templates/TemplateActions.tsx'
import {
  EventTemplatePicker,
  type PickedEventTemplate,
} from '@/features/templates/EventTemplatePicker.tsx'
import {
  createEventFromTemplate,
  formFromEventTemplate,
  linkEventTemplate,
  sectionDrafts,
} from '@/features/templates/fromTemplate.ts'
import { templateFromEvent } from '@/lib/templates/eventTemplate.ts'
import { describeRRule } from '@/lib/recurrence/describe.ts'
import {
  firstOccurrenceKey,
  seriesStartDate,
  type SeriesInput,
  type Timing,
} from '@/lib/recurrence/expand.ts'
import { isLocalDate, type LocalDate } from '@/lib/recurrence/localDate.ts'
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
  setProject,
  type Scope,
} from './eventActions.ts'
import { EventForm } from './EventForm.tsx'
import { editEventForm, newEventForm } from './eventFormState.ts'
import { calendarRoutes, type EventRoutes } from './eventRoutes.ts'
import { describeDates, occurrenceSpan, shortDay } from './format.ts'
import {
  findOccurrence,
  type CalendarRows,
  type ShownOccurrence,
} from './occurrences.ts'

function BackLink({ routes }: { routes: EventRoutes }) {
  return (
    <a
      href={hashOf(routes.back)}
      className="self-start text-sm text-teal-800 underline underline-offset-2"
    >
      ‹ {routes.backLabel}
    </a>
  )
}

function seriesOf(event: CalendarEvent): SeriesInput {
  return {
    id: event.id,
    timing: event.timing,
    rrule: event.rrule,
    rdates: event.rdates,
  }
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
  /** A collection rule: its starting form and the types of waste. */
  initialForm?: EventFormState
  wasteTypes?: readonly WasteType[]
  /** Custom fields of all the calendars. */
  fields?: readonly FieldDefinition[]
  /** A new project: no repetition, opened on its page once made. */
  project?: boolean
  routes?: EventRoutes
}

export function NewEventPage({
  householdId,
  date,
  calendars,
  apply,
  initialForm,
  wasteTypes,
  fields = [],
  project = false,
  routes = calendarRoutes(),
}: NewEventPageProps) {
  // A new project starts with "---" (no calendar)
  const startForm = (day: LocalDate) =>
    initialForm ??
    (project
      ? { ...newEventForm(day, calendars), calendarId: '' }
      : newEventForm(day, calendars))
  const [form, setForm] = useState(() => startForm(date ?? todayIn()))
  const waste = form.wasteTypeId !== ''
  const [picked, setPicked] = useState<PickedEventTemplate | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)

  function pick(template: PickedEventTemplate | null) {
    // The day already chosen in the form, if valid
    const day = isLocalDate(form.startDate)
      ? form.startDate
      : (date ?? todayIn())
    setPicked(template)
    setErrors({})
    setForm(
      template
        ? formFromEventTemplate(template.content, day, calendars, fields)
        : startForm(day),
    )
  }

  // A project can do without a calendar
  if (!waste && !project && !calendars.some((c) => c.kind === 'standard')) {
    return <NoCalendars />
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const parsed = parseEventForm(
      form,
      calendarFields(fields, form.calendarId),
      { project },
    )
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setBusy(true)
    try {
      const changes = picked
        ? await createEventFromTemplate({
            householdId,
            templateId: picked.id,
            values: parsed.data,
            isProject: project,
            sections: picked.content.sections,
          })
        : project
          ? await createEvent(householdId, parsed.data, { isProject: true })
          : await createEvent(householdId, parsed.data)
      changes.forEach(apply)
      const created = changes[0]
      navigate(
        created?.table === 'events' && created.kind === 'upsert'
          ? routes.event(created.row.id, null)
          : routes.back,
        { replace: true },
      )
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <BackLink routes={routes} />
      <OnlineOnly
        what={
          waste
            ? 'aggiungere regole'
            : project
              ? 'creare progetti'
              : 'creare eventi'
        }
      >
        <form
          onSubmit={save}
          noValidate
          aria-label={
            waste ? 'Nuova regola' : project ? 'Nuovo progetto' : 'Nuovo evento'
          }
          className="flex flex-col gap-4"
        >
          {!waste && (
            <EventTemplatePicker
              householdId={householdId}
              project={project}
              pickedId={picked?.id ?? null}
              onPick={pick}
            />
          )}
          <EventForm
            form={form}
            onChange={setForm}
            errors={errors}
            calendars={calendars}
            wasteTypes={wasteTypes}
            fields={fields}
            hideRepeat={project}
            allowNoCalendar={project}
          />
          {failure && <Notice kind="error">{failure}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" busy={busy}>
              {waste
                ? 'Aggiungi regola'
                : project
                  ? 'Crea progetto'
                  : 'Aggiungi evento'}
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => navigate(routes.back, { replace: true })}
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
  wasteTypes?: readonly WasteType[]
  /** Custom fields of all the calendars. */
  fields?: readonly FieldDefinition[]
  /** Sections and their items (projects), and checking an item. */
  sections?: readonly ProjectSection[]
  sectionItems?: readonly SectionItem[]
  onCheckItem?: (item: SectionItem, checked: boolean) => void
  routes?: EventRoutes
}

export function EventPage(props: EventPageProps) {
  const routes = props.routes ?? calendarRoutes()
  const event = props.rows.events.find((e) => e.id === props.eventId)
  if (!event) {
    return (
      <div className="flex flex-col gap-3">
        <BackLink routes={routes} />
        <p className="text-slate-600">
          Questo evento non esiste più: forse è stato eliminato.
        </p>
      </div>
    )
  }
  const key = props.occurrenceKey ?? firstOccurrenceKey(seriesOf(event))
  const occurrence = findOccurrence(props.rows, event.id, key)
  if (!occurrence) {
    return (
      <div className="flex flex-col gap-3">
        <BackLink routes={routes} />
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
      routes={routes}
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
  routes: EventRoutes
  event: CalendarEvent
  occurrence: ShownOccurrence
}

function OccurrencePage({
  householdId,
  rows,
  members,
  apply,
  onToggleDone,
  wasteTypes,
  fields = [],
  sections = [],
  sectionItems = [],
  onCheckItem = () => undefined,
  routes,
  event,
  occurrence,
}: OccurrencePageProps) {
  const [mode, setMode] = useState<Mode>({ kind: 'view' })
  const shown = occurrenceTiming(occurrence)
  // Fields of the calendar of the event (now), and of the one in the form
  const eventFields = calendarFields(fields, event.calendarId)
  // Without a calendar the kept values fill the inputs of any calendar's
  // fields with the same key: putting it back into a calendar finds them
  const formFields =
    event.calendarId === null
      ? fields.filter((field) => field.calendarId !== null)
      : eventFields
  const [form, setForm] = useState<EventFormState>(() =>
    editEventForm(event, shown, formFields),
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)
  const { calendar } = occurrence
  // A series (rule) asks which occurrences change; chosen dates are a list
  // changed as a whole (one date can still be deleted alone)
  const series = event.rrule !== null
  const chosenDates = event.rrule === null && event.rdates !== null
  const opened = { key: occurrence.key, timing: shown }
  // Only an event that does not repeat can be a project
  const canBeProject =
    !event.isProject && !series && !chosenDates && event.wasteTypeId === null
  const hasSections = sections.some((section) => section.eventId === event.id)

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
    const parsed = parseEventForm(
      form,
      calendarFields(fields, form.calendarId),
      { project: event.isProject },
    )
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    if (series && parsed.data.rdates === null) {
      setMode({ kind: 'chooseSave', values: parsed.data })
    } else void save(parsed.data, 'all')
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
          fields: eventFields,
        }),
      () => {
        // Same occurrence still there: stay on it; otherwise (new series,
        // new single event, series moved) back to the calendar
        const stays =
          (!series && !chosenDates && values.rdates === null) ||
          (chosenDates &&
            values.rdates !== null &&
            values.rdates.includes(occurrence.key)) ||
          (scope === 'only' &&
            onlyTimingChanged(
              event,
              { ...values, rrule: event.rrule },
              eventFields,
            ))
        if (stays) {
          setMode({ kind: 'view' })
          setBusy(false)
        } else {
          navigate(routes.back, { replace: true })
        }
      },
    )
  }

  function remove(scope: Scope) {
    return run(
      () => deleteEvent({ householdId, event, opened, scope }),
      () => navigate(routes.back, { replace: true }),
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
        <BackLink routes={routes} />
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
              wasteTypes={wasteTypes}
              fields={fields}
              hideRepeat={event.isProject}
              allowNoCalendar={event.isProject}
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
                    setForm(editEventForm(event, shown, formFields))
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
      <BackLink routes={routes} />
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold wrap-break-word">{event.title}</h2>
        <p className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
          <span
            aria-hidden="true"
            className={`size-3 shrink-0 rounded-full ${colorBackground(occurrence.color)}`}
          />
          {calendar ? (
            <span>
              <span aria-hidden="true">{calendar.icon} </span>
              {calendar.name}
              {calendar.visibility === 'private' && ' (personale)'}
            </span>
          ) : (
            <span>Senza calendario</span>
          )}
          {event.isProject && (
            <span>
              <span aria-hidden="true">· 📋 </span>Progetto
            </span>
          )}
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
              {describeRRule(event.rrule, seriesStartDate(seriesOf(event)))}
            </dd>
          </div>
        )}
        {chosenDates && (
          <div>
            <dt className="text-sm font-medium text-slate-600">Date scelte</dt>
            <dd>{describeDates(event.rdates ?? [], todayIn())}</dd>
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
        <CustomFieldRows fields={eventFields} values={event.customFields} />
      </dl>

      {/* A project without a calendar can always be marked done */}
      {(calendar?.trackDone ?? true) && (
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

      {event.isProject && (
        <ProjectSections
          householdId={householdId}
          project={event}
          sections={sections}
          items={sectionItems}
          apply={apply}
          onCheck={onCheckItem}
        />
      )}

      {failure && <Notice kind="error">{failure}</Notice>}

      <OnlineOnly what="modificare o eliminare gli eventi">
        {mode.kind === 'chooseDelete' ? (
          series || (chosenDates && (event.rdates?.length ?? 0) > 1) ? (
            <ScopeChoice
              question="Quali ripetizioni vuoi eliminare?"
              allowOnly
              allowFollowing={series}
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
                {event.isProject
                  ? `Eliminare il progetto “${event.title}” con tutte le sue sezioni e voci? Non si può annullare.`
                  : `Eliminare l’evento “${event.title}”?`}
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
            {canBeProject && (
              <Button
                variant="secondary"
                busy={busy}
                onClick={() =>
                  void run(
                    () => setProject(event, true),
                    () => setBusy(false),
                  )
                }
              >
                Trasforma in progetto
              </Button>
            )}
            {/* Without a calendar it must stay a project (database too) */}
            {event.isProject && event.calendarId !== null && !hasSections && (
              <Button
                variant="secondary"
                busy={busy}
                onClick={() =>
                  void run(
                    () => setProject(event, false),
                    () => setBusy(false),
                  )
                }
              >
                Non è più un progetto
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
        {mode.kind === 'view' && event.wasteTypeId === null && (
          <TemplateActions
            repo={eventTemplatesRepo}
            householdId={householdId}
            originId={event.templateId}
            defaultName={event.title}
            content={() =>
              templateFromEvent(
                event,
                calendar?.name ?? null,
                eventFields,
                sectionDrafts(event.id, sections, sectionItems),
              )
            }
            keeps={
              event.isProject
                ? 'Il modello ricorda titolo, calendario, orari, campi e sezioni con le loro voci, senza le spunte e senza la data.'
                : 'Il modello ricorda titolo, calendario, orari, ripetizione e campi, senza la data.'
            }
            updateQuestion={(name) =>
              `Sovrascrivere il modello “${name}” con ${event.isProject ? 'questo progetto' : 'questo evento'} così com’è ora?`
            }
            link={async (template) =>
              apply(await linkEventTemplate(event.id, template.id))
            }
          />
        )}
      </OnlineOnly>
    </div>
  )
}

interface ScopeChoiceProps {
  question: string
  /** "Solo questa volta" makes no sense when the repetition changed. */
  allowOnly: boolean
  /** Not for chosen dates: they have no "following" to end. */
  allowFollowing?: boolean
  danger?: boolean
  busy: boolean
  onChoose: (scope: Scope) => void
  onCancel: () => void
}

/** "Solo questa volta / Questa e le successive / Tutte". */
function ScopeChoice({
  question,
  allowOnly,
  allowFollowing = true,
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
        {allowFollowing && button('following', 'Questa e le successive')}
        {button('all', 'Tutte')}
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          Annulla
        </Button>
      </div>
    </div>
  )
}
