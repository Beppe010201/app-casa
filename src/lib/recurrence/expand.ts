// Occurrences of an event in a range of days, with exceptions applied.
//
// rrule computes the repetitions on "floating" times: the wall clock written
// as if it were UTC, so a day is always 24 hours and 09:00 stays 09:00 all
// year. Each floating time is then turned into the exact instant of the
// event's time zone (zoned.ts), which is where daylight saving time counts.
//
// Every occurrence has a stable key: its ORIGINAL local day ('YYYY-MM-DD').
// The rules offered give at most one occurrence a day (see rule.ts).
//
// Chosen dates (RFC 5545 RDATE, `rdates`) add occurrences on those days, at
// the time and with the length of the event. Without a rule the event has
// only its chosen dates; with a rule, the rule's days and the chosen ones.

import { RRule, Weekday, type Options } from 'rrule'
import {
  addDays,
  daysBetween,
  fromUtcMs,
  maxDate,
  timeParts,
  toUtcMs,
  type LocalDate,
  type LocalTime,
} from './localDate.ts'
import { parseRRule, type Frequency, type RuleParts } from './rule.ts'
import { HOME_TIMEZONE, instantToZoned, zonedToInstant } from './zoned.ts'

export type Timing =
  | { allDay: true; startDate: LocalDate; endDate: LocalDate }
  | { allDay: false; startAt: string; endAt: string; timezone: string }

export interface SeriesInput {
  id: string
  timing: Timing
  /** Text form (rule.ts); null = no repetition */
  rrule: string | null
  /** Chosen dates, in order (RDATE); null or missing = none */
  rdates?: readonly LocalDate[] | null
}

export type ExceptionInput =
  | { occurrenceKey: LocalDate; action: 'cancelled' }
  | { occurrenceKey: LocalDate; action: 'moved'; timing: Timing }

export interface Occurrence {
  eventId: string
  /** Original local day: identifies the occurrence for "done" and exceptions */
  key: LocalDate
  allDay: boolean
  /** First and last local day the occurrence touches */
  startDate: LocalDate
  endDate: LocalDate
  /** Timed occurrences only: exact instants */
  startAt?: Date
  endAt?: Date
  moved: boolean
}

const FREQ: Record<Frequency, number> = {
  daily: RRule.DAILY,
  weekly: RRule.WEEKLY,
  monthly: RRule.MONTHLY,
  yearly: RRule.YEARLY,
}

function floating(date: LocalDate, time: LocalTime = '00:00'): Date {
  const { hours, minutes } = timeParts(time)
  return new Date(toUtcMs(date) + (hours * 60 + minutes) * 60_000)
}

function rruleOptions(parts: RuleParts, start: Date): Partial<Options> {
  const options: Partial<Options> = {
    freq: FREQ[parts.frequency],
    interval: parts.interval,
    dtstart: start,
    wkst: RRule.MO,
  }
  if (parts.count !== undefined) options.count = parts.count
  if (parts.until !== undefined) {
    // The whole last day is included
    options.until = new Date(toUtcMs(parts.until) + 86_399_999)
  }
  if (parts.byDay) {
    options.byweekday = parts.byDay.map((d) =>
      d.nth === undefined
        ? new Weekday(d.weekday)
        : new Weekday(d.weekday, d.nth),
    )
  }
  if (parts.byMonthDay !== undefined) options.bymonthday = [parts.byMonthDay]
  if (parts.byMonth !== undefined) options.bymonth = [parts.byMonth]
  return options
}

/** Local start of the series (day and wall-clock time) and its length. */
function seriesShape(timing: Timing) {
  if (timing.allDay) {
    return {
      startDate: timing.startDate,
      startTime: '00:00',
      days: daysBetween(timing.startDate, timing.endDate),
      durationMs: 0,
      timezone: HOME_TIMEZONE,
    }
  }
  const start = instantToZoned(timing.startAt, timing.timezone)
  const durationMs = Math.max(
    0,
    Date.parse(timing.endAt) - Date.parse(timing.startAt),
  )
  return {
    startDate: start.date,
    startTime: start.time,
    days: Math.ceil(durationMs / 86_400_000) + 1,
    durationMs,
    timezone: timing.timezone,
  }
}

/** The repetitions of a series as a rrule object; null = single event. */
function seriesRule(series: SeriesInput): RRule | null {
  if (!series.rrule) return null
  const parts = parseRRule(series.rrule)
  if (!parts) return null
  const shape = seriesShape(series.timing)
  return new RRule(
    rruleOptions(parts, floating(shape.startDate, shape.startTime)),
  )
}

function makeOccurrence(
  eventId: string,
  key: LocalDate,
  timing: Timing,
  moved: boolean,
  displayTimezone: string,
): Occurrence {
  if (timing.allDay) {
    return {
      eventId,
      key,
      allDay: true,
      startDate: timing.startDate,
      endDate: maxDate(timing.startDate, timing.endDate),
      moved,
    }
  }
  const startAt = new Date(timing.startAt)
  const endAt = new Date(Math.max(Date.parse(timing.endAt), startAt.getTime()))
  const startDate = instantToZoned(startAt, displayTimezone).date
  // The end is excluded: an event ending at midnight does not touch the next day
  const lastMs =
    endAt.getTime() > startAt.getTime() ? endAt.getTime() - 1 : endAt.getTime()
  const endDate = instantToZoned(new Date(lastMs), displayTimezone).date
  return {
    eventId,
    key,
    allDay: false,
    startDate,
    endDate,
    startAt,
    endAt,
    moved,
  }
}

/** Timing of the occurrence of the series that falls on `key`. */
function timingOn(series: SeriesInput, key: LocalDate): Timing {
  const { timing } = series
  if (timing.allDay) {
    const days = daysBetween(timing.startDate, timing.endDate)
    return { allDay: true, startDate: key, endDate: addDays(key, days) }
  }
  const shape = seriesShape(timing)
  const startAt = zonedToInstant(key, shape.startTime, shape.timezone)
  const endAt = new Date(startAt.getTime() + shape.durationMs)
  return {
    allDay: false,
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
    timezone: shape.timezone,
  }
}

function overlaps(
  occurrence: Occurrence,
  from: LocalDate,
  to: LocalDate,
): boolean {
  return occurrence.startDate <= to && occurrence.endDate >= from
}

/** Original days of the series between two days (included). */
function seriesKeys(
  series: SeriesInput,
  from: LocalDate,
  to: LocalDate,
): LocalDate[] {
  const rule = seriesRule(series)
  const chosen = (series.rdates ?? []).filter((day) => day >= from && day <= to)
  if (!rule) {
    if (series.rdates?.length) return chosen
    const start = seriesShape(series.timing).startDate
    return start >= from && start <= to ? [start] : []
  }
  const ruled = rule
    .between(floating(from), floating(to, '23:59'), true)
    .map((date) => fromUtcMs(date.getTime()).slice(0, 10))
  return chosen.length === 0
    ? ruled
    : [...new Set([...ruled, ...chosen])].sort()
}

/** True when the series has an occurrence on that day. */
export function hasOccurrenceOn(series: SeriesInput, key: LocalDate): boolean {
  return seriesKeys(series, key, key).includes(key)
}

/**
 * Occurrences touching the days from `from` to `to` (both included), in
 * order. Cancelled ones are left out; moved ones appear at their new time,
 * also when their original day is outside the range.
 */
export function expandSeries(
  series: SeriesInput,
  exceptions: readonly ExceptionInput[],
  from: LocalDate,
  to: LocalDate,
  displayTimezone: string = HOME_TIMEZONE,
): Occurrence[] {
  const byKey = new Map(exceptions.map((e) => [e.occurrenceKey, e]))
  // An occurrence that started some days earlier may still be going on
  const lookBack = seriesShape(series.timing).days
  const result: Occurrence[] = []

  for (const key of seriesKeys(series, addDays(from, -lookBack), to)) {
    if (byKey.has(key)) continue
    const occurrence = makeOccurrence(
      series.id,
      key,
      timingOn(series, key),
      false,
      displayTimezone,
    )
    if (overlaps(occurrence, from, to)) result.push(occurrence)
  }

  for (const exception of exceptions) {
    if (exception.action !== 'moved') continue
    if (!hasOccurrenceOn(series, exception.occurrenceKey)) continue
    const occurrence = makeOccurrence(
      series.id,
      exception.occurrenceKey,
      exception.timing,
      true,
      displayTimezone,
    )
    if (overlaps(occurrence, from, to)) result.push(occurrence)
  }

  return result.sort(compareOccurrences)
}

/** By day; on the same day all-day first, then by time, then by key. */
export function compareOccurrences(a: Occurrence, b: Occurrence): number {
  if (a.startDate !== b.startDate) return a.startDate < b.startDate ? -1 : 1
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1
  const at = a.startAt?.getTime() ?? 0
  const bt = b.startAt?.getTime() ?? 0
  if (at !== bt) return at - bt
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0
}

/** Number of occurrences of the series before that day (to split it). */
export function countBefore(series: SeriesInput, key: LocalDate): number {
  const start = seriesStartDate(series)
  return start < key ? seriesKeys(series, start, addDays(key, -1)).length : 0
}

/** First local day of the series. */
export function seriesStartDate(series: SeriesInput): LocalDate {
  const start = seriesShape(series.timing).startDate
  const first = series.rdates?.[0]
  if (first === undefined) return start
  return series.rrule && start < first ? start : first
}

/**
 * Key of the first occurrence: the start day is not always one (e.g. a
 * series starting on Sunday that repeats on Tuesdays). Before exceptions.
 */
export function firstOccurrenceKey(series: SeriesInput): LocalDate {
  const start = seriesStartDate(series)
  for (const days of [31, 400, 4000]) {
    const first = seriesKeys(series, start, addDays(start, days))[0]
    if (first !== undefined) return first
  }
  return start
}

/** Last day of a series that ends, null if it goes on forever. */
export function seriesLastDate(series: SeriesInput): LocalDate | null {
  const rule = seriesRule(series)
  const lastChosen = series.rdates?.[series.rdates.length - 1]
  if (!rule) return lastChosen ?? seriesShape(series.timing).startDate
  const parts = parseRRule(series.rrule ?? '')
  if (!parts || (parts.count === undefined && parts.until === undefined))
    return null
  const all = rule.all()
  const last = all[all.length - 1]
  const ruled = last ? fromUtcMs(last.getTime()) : null
  if (lastChosen === undefined) return ruled
  return ruled === null || lastChosen > ruled ? lastChosen : ruled
}
