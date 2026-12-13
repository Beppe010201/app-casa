import { useEffect, useState } from 'react'
import type { Route } from '@/app/routes.ts'
import { Notice } from '@/components/Notice.tsx'
import { OnlineOnly } from '@/components/OnlineOnly.tsx'
import type { Member } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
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
  const { state, apply, setHidden, setDone } = calendars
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
            apply={apply}
            reload={reload}
          />
        </OnlineOnly>
      )}
    </div>
  )
}
