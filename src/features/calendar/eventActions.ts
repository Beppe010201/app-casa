// Saving and deleting events, also one occurrence or part of a series.
//
//   scope 'only'       this occurrence: moved (only date/time changed) or
//                      cancelled and replaced by a single event (other changes)
//   scope 'following'  this and the following: the series is split in two
//                      (series.ts); the past stays as it was
//   scope 'all'        the whole series; a change of day moves the whole series
//                      by the same number of days
//
// Each function returns the changes to show at once (realtime confirms them).

import type { CalendarChange } from '@/data/calendarRealtime.ts'
import { eventsRepo } from '@/data/eventsRepo.ts'
import type {
  CalendarEvent,
  EventException,
  OccurrenceStatus,
} from '@/data/types.ts'
import { newId } from '@/lib/ids.ts'
import type { Timing } from '@/lib/recurrence/expand.ts'
import {
  addDays,
  daysBetween,
  type LocalDate,
} from '@/lib/recurrence/localDate.ts'
import { buildRRule, parseRRule, withEnd } from '@/lib/recurrence/rule.ts'
import { splitSeries } from '@/lib/recurrence/series.ts'
import { instantToZoned, zonedToInstant } from '@/lib/recurrence/zoned.ts'
import type { EventFormValues } from '@/lib/validation/eventForms.ts'

export type Scope = 'only' | 'following' | 'all'

/** The occurrence opened: its key and where it is shown. */
export interface OpenedOccurrence {
  key: LocalDate
  timing: Timing
}

/** First local day of a timing. */
export function timingStartDate(timing: Timing): LocalDate {
  return timing.allDay
    ? timing.startDate
    : instantToZoned(timing.startAt, timing.timezone).date
}

function sameTiming(a: Timing, b: Timing): boolean {
  if (a.allDay && b.allDay) {
    return a.startDate === b.startDate && a.endDate === b.endDate
  }
  if (!a.allDay && !b.allDay) {
    return (
      Date.parse(a.startAt) === Date.parse(b.startAt) &&
      Date.parse(a.endAt) === Date.parse(b.endAt)
    )
  }
  return false
}

/**
 * The timing of the form moved to another first day, keeping its times and
 * its length (used to move a whole series).
 */
export function timingFrom(timing: Timing, startDate: LocalDate): Timing {
  if (timing.allDay) {
    const days = daysBetween(timing.startDate, timing.endDate)
    return { allDay: true, startDate, endDate: addDays(startDate, days) }
  }
  const time = instantToZoned(timing.startAt, timing.timezone).time
  const startAt = zonedToInstant(startDate, time, timing.timezone)
  const length = Date.parse(timing.endAt) - Date.parse(timing.startAt)
  return {
    allDay: false,
    startAt: startAt.toISOString(),
    endAt: new Date(startAt.getTime() + length).toISOString(),
    timezone: timing.timezone,
  }
}

const upsertEvent = (row: CalendarEvent): CalendarChange => ({
  table: 'events',
  kind: 'upsert',
  row,
})
const upsertException = (row: EventException): CalendarChange => ({
  table: 'exceptions',
  kind: 'upsert',
  row,
})
const upsertStatus = (row: OccurrenceStatus): CalendarChange => ({
  table: 'statuses',
  kind: 'upsert',
  row,
})

export async function createEvent(
  householdId: string,
  values: EventFormValues,
): Promise<CalendarChange[]> {
  const saved = await eventsRepo.create({
    householdId,
    calendarId: values.calendarId,
    title: values.title,
    color: values.color,
    description: values.description,
    timing: values.timing,
    rrule: values.rrule,
  })
  return [upsertEvent(saved)]
}

interface SaveInput {
  householdId: string
  event: CalendarEvent
  /** The occurrence opened (repeating events). */
  opened: OpenedOccurrence
  values: EventFormValues
  scope: Scope
  /** Exceptions and statuses of this event (copied when splitting). */
  exceptions: readonly EventException[]
  statuses: readonly OccurrenceStatus[]
}

/** True when only date or time changed (an occurrence can just be moved). */
export function onlyTimingChanged(
  event: CalendarEvent,
  values: EventFormValues,
): boolean {
  return (
    values.title === event.title &&
    values.color === event.color &&
    values.description === event.description &&
    values.calendarId === event.calendarId &&
    values.rrule === event.rrule
  )
}

export async function saveEvent(input: SaveInput): Promise<CalendarChange[]> {
  if (input.event.rrule === null || input.scope === 'all') {
    return saveAll(input)
  }
  if (input.scope === 'only') return saveOnly(input)
  return saveFollowing(input)
}

async function saveAll({
  event,
  opened,
  values,
}: SaveInput): Promise<CalendarChange[]> {
  let timing = values.timing
  let rrule = values.rrule
  if (event.rrule !== null) {
    // The form shows one occurrence: move the series start by the same days
    const shift = daysBetween(
      timingStartDate(opened.timing),
      timingStartDate(values.timing),
    )
    const start = addDays(timingStartDate(event.timing), shift)
    timing = timingFrom(values.timing, start)
    rrule = values.repeat ? buildRRule(values.repeat, start) : null
  }
  const saved = await eventsRepo.update(event.id, {
    calendarId: values.calendarId,
    title: values.title,
    color: values.color,
    description: values.description,
    timing,
    rrule,
  })
  return [upsertEvent(saved)]
}

async function saveOnly({
  householdId,
  event,
  opened,
  values,
}: SaveInput): Promise<CalendarChange[]> {
  if (onlyTimingChanged(event, { ...values, rrule: event.rrule })) {
    if (sameTiming(opened.timing, values.timing)) return []
    const moved = await eventsRepo.setException(
      householdId,
      event.id,
      opened.key,
      { action: 'moved', timing: values.timing },
    )
    return [upsertException(moved)]
  }
  // Other changes: this occurrence becomes an event of its own
  const created = await eventsRepo.create({
    householdId,
    calendarId: values.calendarId,
    title: values.title,
    color: values.color,
    description: values.description,
    timing: values.timing,
    rrule: null,
  })
  const cancelled = await eventsRepo.setException(
    householdId,
    event.id,
    opened.key,
    { action: 'cancelled' },
  )
  return [upsertEvent(created), upsertException(cancelled)]
}

async function saveFollowing(input: SaveInput): Promise<CalendarChange[]> {
  const { householdId, event, opened, values } = input
  const series = { id: event.id, timing: event.timing, rrule: event.rrule }
  const split = splitSeries(series, opened.key)
  if (split.before === null) return saveAll({ ...input, scope: 'all' })

  // Same number of times as before: the new series gets the ones left
  let rrule = values.rrule
  const oldParts = event.rrule ? parseRRule(event.rrule) : null
  const newParts = rrule ? parseRRule(rrule) : null
  if (
    rrule &&
    oldParts?.count !== undefined &&
    newParts?.count === oldParts.count
  ) {
    rrule = withEnd(rrule, {
      kind: 'count',
      count: parseRRule(split.after)!.count!,
    })
  }

  // First the new series, then the old one ends: if the second step fails,
  // some occurrences show twice (visible, fixable) instead of disappearing
  const newEventId = newId()
  const created = await eventsRepo.create({
    id: newEventId,
    householdId,
    calendarId: values.calendarId,
    title: values.title,
    color: values.color,
    description: values.description,
    timing: values.timing,
    rrule,
  })
  const ended = await eventsRepo.update(event.id, { rrule: split.before })
  const changes = [upsertEvent(created), upsertEvent(ended)]

  // Cancelled, moved and done occurrences from here on follow the new series
  for (const exception of input.exceptions) {
    if (exception.eventId !== event.id || exception.occurrenceKey < opened.key)
      continue
    const copy = await eventsRepo.setException(
      householdId,
      newEventId,
      exception.occurrenceKey,
      exception.action === 'cancelled'
        ? { action: 'cancelled' }
        : { action: 'moved', timing: exception.timing },
    )
    changes.push(upsertException(copy))
  }
  for (const status of input.statuses) {
    if (
      status.eventId !== event.id ||
      status.occurrenceKey < opened.key ||
      !status.done
    )
      continue
    const copy = await eventsRepo.setDone({
      householdId,
      eventId: newEventId,
      occurrenceKey: status.occurrenceKey,
      done: true,
    })
    changes.push(upsertStatus(copy))
  }
  return changes
}

interface DeleteInput {
  householdId: string
  event: CalendarEvent
  opened: OpenedOccurrence
  scope: Scope
}

export async function deleteEvent({
  householdId,
  event,
  opened,
  scope,
}: DeleteInput): Promise<CalendarChange[]> {
  if (event.rrule === null || scope === 'all') {
    await eventsRepo.remove(event.id)
    return [{ table: 'events', kind: 'delete', id: event.id }]
  }
  if (scope === 'only') {
    const cancelled = await eventsRepo.setException(
      householdId,
      event.id,
      opened.key,
      { action: 'cancelled' },
    )
    return [upsertException(cancelled)]
  }
  const split = splitSeries(
    { id: event.id, timing: event.timing, rrule: event.rrule },
    opened.key,
  )
  if (split.before === null) {
    await eventsRepo.remove(event.id)
    return [{ table: 'events', kind: 'delete', id: event.id }]
  }
  const ended = await eventsRepo.update(event.id, { rrule: split.before })
  return [upsertEvent(ended)]
}

/** A moved occurrence goes back to the time of the series. */
export async function restoreOccurrence(
  exception: EventException,
): Promise<CalendarChange[]> {
  await eventsRepo.removeException(exception.id)
  return [{ table: 'exceptions', kind: 'delete', id: exception.id }]
}
