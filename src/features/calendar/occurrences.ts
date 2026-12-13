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
  calendar: Calendar
  /** Color shown: the event's own, otherwise its calendar's. */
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

export function statusKey(eventId: string, occurrenceKey: string): string {
  return `${eventId}/${occurrenceKey}`
}

/**
 * Occurrences touching the days from `from` to `to` (both included), of the
 * calendars not hidden, in order. Events of an unknown calendar (deleted
 * meanwhile) are left out.
 */
export function occurrencesBetween(
  rows: CalendarRows,
  hidden: readonly string[],
  from: LocalDate,
  to: LocalDate,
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
    const calendar = calendars.get(event.calendarId)
    if (!calendar) continue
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
        color: event.color ?? calendar.color,
        status: statuses.get(statusKey(event.id, occurrence.key)) ?? null,
      })
    }
  }
  return result.sort(
    (a, b) =>
      compareOccurrences(a, b) ||
      a.calendar.position - b.calendar.position ||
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
      a.calendar.position - b.calendar.position ||
      a.calendar.name.localeCompare(b.calendar.name, 'it'),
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
  const candidates = occurrencesBetween(sameEvent, [], day, day)
  return candidates.find((occurrence) => occurrence.key === key) ?? null
}
