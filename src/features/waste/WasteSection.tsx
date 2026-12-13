// The Differenziata section: what is collected today and tomorrow, the next
// collections, the types of waste with their instructions and rules.
// Collections are events of the household's waste calendar (one per type
// and rule), so they come with the calendar data and work offline the same.

import { useState } from 'react'
import { hashOf, type Route } from '@/app/routes.ts'
import { colorBackground } from '@/components/colorClasses.ts'
import { Notice } from '@/components/Notice.tsx'
import { OnlineOnly } from '@/components/OnlineOnly.tsx'
import type { Calendar, Member, WasteType } from '@/data/types.ts'
import { isReady } from '@/features/calendar/calendarState.ts'
import {
  CalendarLoading,
  CalendarStatus,
} from '@/features/calendar/CalendarStatus.tsx'
import { EventPage, NewEventPage } from '@/features/calendar/EventPage.tsx'
import type { EventRoutes } from '@/features/calendar/eventRoutes.ts'
import { newWasteRuleForm } from '@/features/calendar/eventFormState.ts'
import { relativeDay, shortDay } from '@/features/calendar/format.ts'
import {
  onDay,
  type CalendarRows,
  type ShownOccurrence,
} from '@/features/calendar/occurrences.ts'
import { OccurrenceRow } from '@/features/calendar/OccurrenceRow.tsx'
import { useCalendars } from '@/features/calendar/useCalendars.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { seriesStartDate } from '@/lib/recurrence/expand.ts'
import { addDays, type LocalDate } from '@/lib/recurrence/localDate.ts'
import { todayIn } from '@/lib/recurrence/zoned.ts'
import { sortCategories } from '@/lib/shopping/grouping.ts'
import {
  describeRule,
  NEXT_DATE_DAYS,
  UPCOMING_DAYS,
  wasteOccurrences,
} from './wasteView.ts'
import { WasteTypesScreen } from './WasteTypesScreen.tsx'

type WasteRoute = Extract<
  Route,
  { name: 'waste' | 'wasteType' | 'newWasteRule' | 'wasteEvent' }
>

interface SectionProps {
  /** Signed-in user (who marks "done"). */
  userId: string
  householdId: string
}

interface WasteSectionProps extends SectionProps {
  route: WasteRoute
  members: readonly Member[]
}

const wasteEventRoute = (eventId: string, key: LocalDate | null): Route => ({
  name: 'wasteEvent',
  eventId,
  key,
})

export function WasteSection({
  userId,
  householdId,
  route,
  members,
}: WasteSectionProps) {
  const calendars = useCalendars(userId, householdId)
  const { state, apply, setDone } = calendars
  const [doneFailure, setDoneFailure] = useState<string>()

  const status = (
    <>
      <CalendarStatus
        state={state}
        reload={calendars.reload}
        sync={calendars.sync}
        discarded={calendars.discarded}
        onDismissDiscarded={calendars.dismissDiscarded}
      />
      {doneFailure && <Notice kind="error">{doneFailure}</Notice>}
    </>
  )

  if (!isReady(state)) {
    return (
      <div className="flex flex-col gap-4">
        {status}
        <CalendarLoading state={state} />
      </div>
    )
  }

  const wasteCalendar = state.calendars.find((c) => c.kind === 'waste')
  const types = sortCategories(state.wasteTypes)

  function toggleDone(occurrence: ShownOccurrence, done: boolean) {
    setDoneFailure(undefined)
    setDone(occurrence.event.id, occurrence.key, done).catch((error) =>
      setDoneFailure(errorMessage(error)),
    )
  }

  let page
  if (!wasteCalendar) {
    page = (
      <p className="text-slate-600">
        Il calendario della differenziata non è ancora arrivato: serve la
        connessione, la prima volta. Se il problema resta, ricarica la pagina.
      </p>
    )
  } else if (route.name === 'waste') {
    page = (
      <WasteOverview
        rows={state}
        wasteCalendar={wasteCalendar}
        types={types}
        onToggleDone={toggleDone}
      />
    )
  } else if (route.name === 'wasteType') {
    page = (
      <WasteTypePage
        rows={state}
        wasteCalendar={wasteCalendar}
        type={types.find((type) => type.id === route.typeId)}
      />
    )
  } else if (route.name === 'newWasteRule') {
    const type = types.find((candidate) => candidate.id === route.typeId)
    page = type ? (
      <NewEventPage
        householdId={householdId}
        date={null}
        calendars={state.calendars}
        apply={apply}
        initialForm={newWasteRuleForm(todayIn(), wasteCalendar.id, type.id)}
        wasteTypes={types}
        routes={{
          back: { name: 'wasteType', typeId: type.id },
          backLabel: type.name,
          event: wasteEventRoute,
        }}
      />
    ) : (
      <MissingType />
    )
  } else {
    const event = state.events.find((e) => e.id === route.eventId)
    const type = types.find((t) => t.id === event?.wasteTypeId)
    const routes: EventRoutes = {
      back: type ? { name: 'wasteType', typeId: type.id } : { name: 'waste' },
      backLabel: type?.name ?? 'Differenziata',
      event: wasteEventRoute,
    }
    page = (
      <EventPage
        householdId={householdId}
        eventId={route.eventId}
        occurrenceKey={route.key}
        rows={state}
        members={members}
        apply={apply}
        onToggleDone={toggleDone}
        wasteTypes={types}
        routes={routes}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {status}
      {page}
    </div>
  )
}

function MissingType() {
  return (
    <div className="flex flex-col gap-3">
      <a
        href={hashOf({ name: 'waste' })}
        className="self-start text-sm text-teal-800 underline underline-offset-2"
      >
        ‹ Differenziata
      </a>
      <p className="text-slate-600">
        Questo tipo di rifiuto non esiste più: forse è stato eliminato.
      </p>
    </div>
  )
}

interface OverviewProps {
  rows: CalendarRows
  wasteCalendar: Calendar
  types: readonly WasteType[]
  onToggleDone: (occurrence: ShownOccurrence, done: boolean) => void
}

function WasteOverview({
  rows,
  wasteCalendar,
  types,
  onToggleDone,
}: OverviewProps) {
  const today = todayIn()
  const tomorrow = addDays(today, 1)
  const thisYear = Number(today.slice(0, 4))
  const upcoming = wasteOccurrences(
    rows,
    wasteCalendar,
    today,
    addDays(today, UPCOMING_DAYS - 1),
  )
  const later = wasteOccurrences(
    rows,
    wasteCalendar,
    addDays(today, UPCOMING_DAYS),
    addDays(today, NEXT_DATE_DAYS),
  )
  const typeById = new Map(types.map((type) => [type.id, type]))
  const hasRules = rows.events.some(
    (event) =>
      event.calendarId === wasteCalendar.id && event.wasteTypeId !== null,
  )

  const row = (occurrence: ShownOccurrence, day: LocalDate) => (
    <li key={`${occurrence.event.id}/${occurrence.key}`}>
      <OccurrenceRow
        occurrence={occurrence}
        day={day}
        onToggleDone={onToggleDone}
        icon={typeById.get(occurrence.event.wasteTypeId ?? '')?.icon}
        link={(shown) => wasteEventRoute(shown.event.id, shown.key)}
      />
    </li>
  )

  const card = (title: string, day: LocalDate) => {
    const items = onDay(upcoming, day)
    return (
      <section
        aria-labelledby={`waste-${day}`}
        className="flex flex-col gap-1 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200"
      >
        <h2 id={`waste-${day}`} className="font-semibold">
          {title}
          <span className="font-normal text-slate-600"> · {shortDay(day)}</span>
        </h2>
        {items.length === 0 ? (
          <p className="text-sm text-slate-600">Nessuna raccolta</p>
        ) : (
          <ul className="flex flex-col">{items.map((o) => row(o, day))}</ul>
        )}
      </section>
    )
  }

  const nextDays: LocalDate[] = []
  for (let i = 2; i < UPCOMING_DAYS; i++) nextDays.push(addDays(today, i))
  const busyDays = nextDays.filter((day) => onDay(upcoming, day).length > 0)

  const nextOf = (typeId: string) =>
    [...upcoming, ...later].find(
      (occurrence) =>
        occurrence.event.wasteTypeId === typeId && occurrence.endDate >= today,
    )

  return (
    <div className="flex flex-col gap-6">
      {!hasRules && types.length > 0 && (
        <p className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900 ring-1 ring-teal-200">
          Non ci sono ancora date di raccolta: apri un tipo di rifiuto qui sotto
          e scegli “Aggiungi regola”.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {card('Oggi', today)}
        {card('Domani si raccoglie', tomorrow)}
      </div>

      <section aria-labelledby="waste-next" className="flex flex-col gap-3">
        <h2 id="waste-next" className="text-lg font-semibold">
          Prossime raccolte
        </h2>
        {busyDays.length === 0 ? (
          <p className="text-sm text-slate-600">
            Nessuna raccolta nelle prossime due settimane.
          </p>
        ) : (
          busyDays.map((day) => (
            <section key={day} aria-labelledby={`waste-day-${day}`}>
              <h3
                id={`waste-day-${day}`}
                className="mb-1 text-sm font-semibold text-slate-700 first-letter:uppercase"
              >
                {relativeDay(day, today, thisYear)}
              </h3>
              <ul className="flex flex-col">
                {onDay(upcoming, day).map((o) => row(o, day))}
              </ul>
            </section>
          ))
        )}
      </section>

      <section aria-labelledby="waste-types" className="flex flex-col gap-2">
        <h2 id="waste-types" className="text-lg font-semibold">
          Tipi di rifiuto
        </h2>
        {types.length === 0 ? (
          <p className="text-sm text-slate-600">
            Nessun tipo di rifiuto: aggiungili da Impostazioni → Differenziata.
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {types.map((type) => {
              const next = nextOf(type.id)
              return (
                <li key={type.id}>
                  <a
                    href={hashOf({ name: 'wasteType', typeId: type.id })}
                    className="flex min-h-11 items-center gap-2 rounded-lg px-2 py-2 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
                  >
                    <span
                      aria-hidden="true"
                      className={`size-3 shrink-0 rounded-full ${colorBackground(type.color)}`}
                    />
                    <span aria-hidden="true" className="text-xl">
                      {type.icon}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="wrap-break-word">{type.name}</span>
                      <span className="text-sm text-slate-600 first-letter:uppercase">
                        {next
                          ? `Prossima: ${relativeDay(next.startDate, today, thisYear)}`
                          : 'Nessuna data in programma'}
                      </span>
                    </span>
                    <span aria-hidden="true" className="text-slate-400">
                      ›
                    </span>
                  </a>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

interface TypePageProps {
  rows: CalendarRows
  wasteCalendar: Calendar
  type: WasteType | undefined
}

/** One type: instructions, next dates, collection rules. */
function WasteTypePage({ rows, wasteCalendar, type }: TypePageProps) {
  if (!type) return <MissingType />
  const today = todayIn()
  const thisYear = Number(today.slice(0, 4))
  const next = wasteOccurrences(
    rows,
    wasteCalendar,
    today,
    addDays(today, NEXT_DATE_DAYS),
  )
    .filter((occurrence) => occurrence.event.wasteTypeId === type.id)
    .slice(0, 6)
  const rules = rows.events
    .filter((event) => event.wasteTypeId === type.id)
    .sort((a, b) => seriesStartDate(a).localeCompare(seriesStartDate(b)))

  return (
    <div className="flex flex-col gap-5">
      <a
        href={hashOf({ name: 'waste' })}
        className="self-start text-sm text-teal-800 underline underline-offset-2"
      >
        ‹ Differenziata
      </a>
      <h2 className="flex items-center gap-2 text-xl font-semibold">
        <span
          aria-hidden="true"
          className={`size-3 shrink-0 rounded-full ${colorBackground(type.color)}`}
        />
        <span aria-hidden="true">{type.icon}</span>
        <span className="min-w-0 wrap-break-word">{type.name}</span>
      </h2>

      <section aria-labelledby="type-instructions">
        <h3
          id="type-instructions"
          className="text-sm font-medium text-slate-600"
        >
          Istruzioni
        </h3>
        <p className="whitespace-pre-wrap wrap-break-word">
          {type.instructions ??
            'Nessuna istruzione: puoi scriverle da Impostazioni → Differenziata.'}
        </p>
      </section>

      <section aria-labelledby="type-next">
        <h3 id="type-next" className="text-sm font-medium text-slate-600">
          Prossime raccolte
        </h3>
        {next.length === 0 ? (
          <p className="text-slate-600">Nessuna data in programma.</p>
        ) : (
          <ul className="flex flex-col">
            {next.map((occurrence) => (
              <li key={`${occurrence.event.id}/${occurrence.key}`}>
                <a
                  href={hashOf(
                    wasteEventRoute(occurrence.event.id, occurrence.key),
                  )}
                  className="flex min-h-11 items-center rounded-lg px-2 py-2 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
                >
                  <span className="first-letter:uppercase">
                    {relativeDay(occurrence.startDate, today, thisYear)}
                    {occurrence.moved && ' · spostata'}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="type-rules" className="flex flex-col gap-2">
        <h3 id="type-rules" className="text-sm font-medium text-slate-600">
          Regole di raccolta
        </h3>
        {rules.length === 0 ? (
          <p className="text-slate-600">
            Nessuna regola: aggiungine una per avere le date di raccolta.
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {rules.map((rule) => (
              <li key={rule.id}>
                <a
                  href={hashOf(wasteEventRoute(rule.id, null))}
                  className="flex min-h-11 items-center gap-2 rounded-lg px-2 py-2 ring-1 ring-slate-200 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
                >
                  <span className="min-w-0 flex-1 wrap-break-word">
                    {describeRule(rule, today)}
                  </span>
                  <span aria-hidden="true" className="text-slate-400">
                    ›
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
        <OnlineOnly what="aggiungere regole">
          <a
            href={hashOf({ name: 'newWasteRule', typeId: type.id })}
            className="self-start rounded-lg bg-teal-700 px-4 py-2 font-medium text-white hover:bg-teal-800 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            Aggiungi regola
          </a>
        </OnlineOnly>
      </section>
    </div>
  )
}

/** Settings → Differenziata: the types of waste, kept up to date. */
export function WasteTypesSettingsSection({
  userId,
  householdId,
}: SectionProps) {
  const calendars = useCalendars(userId, householdId)
  const { state, apply, reload } = calendars
  return (
    <div className="flex flex-col gap-4">
      <CalendarStatus
        state={state}
        reload={reload}
        sync={calendars.sync}
        discarded={calendars.discarded}
        onDismissDiscarded={calendars.dismissDiscarded}
      />
      {!isReady(state) ? (
        <CalendarLoading state={state} />
      ) : (
        <OnlineOnly what="modificare i tipi di rifiuto">
          <WasteTypesScreen
            householdId={householdId}
            wasteTypes={state.wasteTypes}
            events={state.events}
            apply={apply}
            reload={reload}
          />
        </OnlineOnly>
      )}
    </div>
  )
}
