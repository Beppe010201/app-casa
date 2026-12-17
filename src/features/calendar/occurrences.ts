// What the views show: the occurrences of the visible calendars in a range of
// days, each with its event, calendar and "done" status. Pure functions.

import type {
  Calendar,
  CalendarEvent,
  EventException,
  OccurrenceStatus,
} from '@/data/types.ts'
import {
  compareOccurrences,
  expandSeries,
  type ExceptionInput,
  type Occurrence,
} from '@/lib/recurrence/expand.ts'
import type { LocalDate } from '@/lib/recurrence/localDate.ts'
import { instantToZoned } from '@/lib/recurrence/zoned.ts'

export interface ShownOccurrence extends Occurrence {
  event: CalendarEvent
  /**
   * null only for a project without a calendar, opened on its page
   * (findOccurrence): the views never show those.
   */
  calendar: Calendar | null
  /** Color shown: the event's own, otherwise its calendar's (or gray). */
  color: string
  /** "Done" status of this occurrence, if any was ever set. */
  status: OccurrenceStatus | null
}

export interface CalendarRows {
  calendars: readonly Calendar[]
  events: readonly CalendarEvent[]
  exceptions: readonly EventException[]
  statuses: readonly OccurrenceStatus[]
}

function exceptionInput(exception: EventException): ExceptionInput {
  return exception.action === 'cancelled'
    ? { occurrenceKey: exception.occurrenceKey, action: 'cancelled' }
    : {
        occurrenceKey: exception.occurrenceKey,
        action: 'moved',
        timing: exception.timing,
      }
}

/** Color of a project without a calendar and without a color of its own. */
export const NO_CALENDAR_COLOR = '#57534e'

export function statusKey(eventId: string, occurrenceKey: string): string {
  return `${eventId}/${occurrenceKey}`
}

/**
 * Occurrences touching the days from `from` to `to` (both included), of the
 * calendars not hidden, in order. Events of an unknown calendar (deleted
 * meanwhile) are left out, and so are projects without a calendar unless
 * `withoutCalendar` (they appear only in Progetti).
 */
export function occurrencesBetween(
  rows: CalendarRows,
  hidden: readonly string[],
  from: LocalDate,
  to: LocalDate,
  { withoutCalendar = false }: { withoutCalendar?: boolean } = {},
): ShownOccurrence[] {
  const hiddenIds = new Set(hidden)
  const calendars = new Map(
    rows.calendars
      .filter((calendar) => !hiddenIds.has(calendar.id))
      .map((calendar) => [calendar.id, calendar]),
  )
  const exceptionsOf = new Map<string, ExceptionInput[]>()
  for (const exception of rows.exceptions) {
    const list = exceptionsOf.get(exception.eventId) ?? []
    list.push(exceptionInput(exception))
    exceptionsOf.set(exception.eventId, list)
  }
  const statuses = new Map(
    rows.statuses.map((status) => [
      statusKey(status.eventId, status.occurrenceKey),
      status,
    ]),
  )

  const result: ShownOccurrence[] = []
  for (const event of rows.events) {
    const calendar =
      event.calendarId === null ? null : calendars.get(event.calendarId)
    if (calendar === undefined) continue
    if (calendar === null && !withoutCalendar) continue
    const occurrences = expandSeries(
      {
        id: event.id,
        timing: event.timing,
        rrule: event.rrule,
        rdates: event.rdates,
      },
      exceptionsOf.get(event.id) ?? [],
      from,
      to,
    )
    for (const occurrence of occurrences) {
      result.push({
        ...occurrence,
        event,
        calendar,
        color: event.color ?? calendar?.color ?? NO_CALENDAR_COLOR,
        status: statuses.get(statusKey(event.id, occurrence.key)) ?? null,
      })
    }
  }
  return result.sort(
    (a, b) =>
      compareOccurrences(a, b) ||
      (a.calendar?.position ?? -1) - (b.calendar?.position ?? -1) ||
      a.event.title.localeCompare(b.event.title, 'it'),
  )
}

/** The occurrences that touch one day, in order. */
export function onDay(
  occurrences: readonly ShownOccurrence[],
  day: LocalDate,
): ShownOccurrence[] {
  return occurrences.filter(
    (occurrence) => occurrence.startDate <= day && occurrence.endDate >= day,
  )
}

/**
 * Dots of a day in the month grid: the different colors of its events (an
 * event's own color, otherwise its calendar's), in calendar order, at most 3.
 */
export function dotColors(items: readonly ShownOccurrence[]): string[] {
  const ordered = [...items].sort(
    (a, b) =>
      (a.calendar?.position ?? -1) - (b.calendar?.position ?? -1) ||
      (a.calendar?.name ?? '').localeCompare(b.calendar?.name ?? '', 'it'),
  )
  return [...new Set(ordered.map((item) => item.color))].slice(0, 3)
}

/** The occurrence of an event on its original day (to open it). */
export function findOccurrence(
  rows: CalendarRows,
  eventId: string,
  key: LocalDate,
): ShownOccurrence | null {
  const event = rows.events.find((candidate) => candidate.id === eventId)
  if (!event) return null
  const sameEvent: CalendarRows = { ...rows, events: [event] }
  // A moved occurrence can be far from its key: look at its exception first
  const moved = rows.exceptions.find(
    (exception) =>
      exception.eventId === eventId &&
      exception.occurrenceKey === key &&
      exception.action === 'moved',
  )
  const day =
    moved?.action !== 'moved'
      ? key
      : moved.timing.allDay
        ? moved.timing.startDate
        : instantToZoned(moved.timing.startAt).date
  const candidates = occurrencesBetween(sameEvent, [], day, day, {
    withoutCalendar: true,
  })
  return candidates.find((occurrence) => occurrence.key === key) ?? null
}
