import { useEffect, useState } from 'react'
import { hashOf, type Route } from '@/app/routes.ts'
import { Notice } from '@/components/Notice.tsx'
import { OnlineOnly } from '@/components/OnlineOnly.tsx'
import type { Member, SectionItem } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { FieldsEditor } from '@/features/fields/FieldsEditor.tsx'
import { calendarFields } from '@/features/fields/fieldsOf.ts'
import { CalendarsScreen } from './CalendarsScreen.tsx'
import { isReady } from './calendarState.ts'
import { CalendarLoading, CalendarStatus } from './CalendarStatus.tsx'
import { CalendarViews } from './CalendarViews.tsx'
import { EventPage, NewEventPage } from './EventPage.tsx'
import { rememberView } from './lastView.ts'
import type { ShownOccurrence } from './occurrences.ts'
import { useCalendars } from './useCalendars.ts'

interface SectionProps {
  /** Signed-in user (who marks "done"). */
  userId: string
  householdId: string
}

interface CalendarSectionProps extends SectionProps {
  route: Extract<Route, { name: 'calendar' | 'event' | 'newEvent' }>
  members: readonly Member[]
}

/** The Calendars section: the views, one event, a new event. */
export function CalendarSection({
  userId,
  householdId,
  route,
  members,
}: CalendarSectionProps) {
  const calendars = useCalendars(userId, householdId)
  const { state, apply, setHidden, setDone, setItemChecked } = calendars
  const [doneFailure, setDoneFailure] = useState<string>()

  // "‹ Calendario" on an event page goes back to the view seen last
  useEffect(() => {
    if (route.name === 'calendar') rememberView(route)
  }, [route])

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

  function checkItem(item: SectionItem, checked: boolean) {
    setDoneFailure(undefined)
    setItemChecked(item.id, checked).catch((error) =>
      setDoneFailure(errorMessage(error)),
    )
  }

  function toggleDone(occurrence: ShownOccurrence, done: boolean) {
    setDoneFailure(undefined)
    setDone(occurrence.event.id, occurrence.key, done).catch((error) =>
      setDoneFailure(errorMessage(error)),
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {status}
      {route.name === 'calendar' && (
        <CalendarViews
          view={route.view}
          date={route.date}
          rows={state}
          hidden={state.hidden}
          setHidden={setHidden}
          onToggleDone={toggleDone}
        />
      )}
      {route.name === 'newEvent' && (
        <NewEventPage
          householdId={householdId}
          date={route.date}
          calendars={state.calendars}
          fields={state.fields}
          apply={apply}
        />
      )}
      {route.name === 'event' && (
        <EventPage
          householdId={householdId}
          eventId={route.eventId}
          occurrenceKey={route.key}
          rows={state}
          members={members}
          apply={apply}
          onToggleDone={toggleDone}
          wasteTypes={state.wasteTypes}
          fields={state.fields}
          sections={state.sections}
          sectionItems={state.sectionItems}
          onCheckItem={checkItem}
        />
      )}
    </div>
  )
}

/** Settings → Calendari: the calendars the person sees, kept up to date. */
export function CalendarsSettingsSection({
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
        <OnlineOnly what="modificare i calendari">
          <CalendarsScreen
            householdId={householdId}
            calendars={state.calendars}
            events={state.events}
            fields={state.fields}
            apply={apply}
            reload={reload}
          />
        </OnlineOnly>
      )}
    </div>
  )
}

interface CalendarFieldsSectionProps extends SectionProps {
  calendarId: string
}

/** Settings → Calendari → a calendar → its custom fields. */
export function CalendarFieldsSection({
  userId,
  householdId,
  calendarId,
}: CalendarFieldsSectionProps) {
  const calendars = useCalendars(userId, householdId)
  const { state, apply, reload } = calendars
  const back = (
    <a
      href={hashOf({ name: 'calendars' })}
      className="self-start text-sm text-teal-800 underline underline-offset-2"
    >
      ‹ Calendari
    </a>
  )
  if (!isReady(state)) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <CalendarLoading state={state} />
      </div>
    )
  }
  const calendar = state.calendars.find((c) => c.id === calendarId)
  if (!calendar || calendar.kind === 'waste') {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <p className="text-slate-600">
          {calendar
            ? 'Le raccolte della Differenziata non hanno campi personalizzati.'
            : 'Questo calendario non esiste più: forse è stato eliminato.'}
        </p>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      {back}
      <CalendarStatus
        state={state}
        reload={reload}
        sync={calendars.sync}
        discarded={calendars.discarded}
        onDismissDiscarded={calendars.dismissDiscarded}
      />
      <p className="text-sm text-slate-600">
        Campi in più per gli eventi di “{calendar.icon} {calendar.name}” (per
        esempio Costo o Ditta): li trovi nel modulo di ogni evento.
      </p>
      <OnlineOnly what="modificare i campi">
        <FieldsEditor
          householdId={householdId}
          owner={{ calendarId: calendar.id }}
          fields={calendarFields(state.fields, calendar.id)}
          valuesOf="negli eventi"
          apply={apply}
          reload={reload}
        />
      </OnlineOnly>
    </div>
  )
}
