// From the wall clock of a time zone to an exact instant and back, daylight
// saving time included.
//
// Independent of the device's own time zone: every calculation names the time
// zone explicitly (Intl, the time zone database of the browser), never the
// clock of the system. The result is the same on a PC in Rome, a CI server in
// UTC or a phone abroad.
//
// The two nights of the clock change (rules of the app, docs/DECISIONI.md):
// * a time that does not exist (last Sunday of March, 02:00-02:59 in Rome) is
//   moved forward by the length of the jump: 02:30 becomes 03:30. Same as
//   reading the time with the offset in force before the change;
// * a time that happens twice (last Sunday of October, 02:00-02:59 in Rome)
//   is the first one, still in summer time.

import {
  dateParts,
  makeDate,
  timeParts,
  type LocalDate,
  type LocalTime,
} from './localDate.ts'

/** Time zone of the household (CLAUDE.md 5.4). */
export const HOME_TIMEZONE = 'Europe/Rome'

const MINUTE = 60_000
const HALF_DAY = 12 * 60 * MINUTE

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatter(timezone: string): Intl.DateTimeFormat {
  let found = formatters.get(timezone)
  if (!found) {
    found = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    formatters.set(timezone, found)
  }
  return found
}

interface WallClock {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

/** The clock of the time zone at an instant. */
function wallClock(ms: number, timezone: string): WallClock {
  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {}
  for (const part of formatter(timezone).formatToParts(ms)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value)
  }
  return {
    year: parts.year!,
    month: parts.month!,
    day: parts.day!,
    // Some engines write midnight as 24
    hour: parts.hour! % 24,
    minute: parts.minute!,
    second: parts.second!,
  }
}

/** The wall clock written as if it were UTC (a plain number to compare). */
function wallAsUtc(clock: WallClock): number {
  return Date.UTC(
    clock.year,
    clock.month - 1,
    clock.day,
    clock.hour,
    clock.minute,
    clock.second,
  )
}

/** Offset of the time zone from UTC at an instant, in ms (Rome: +1 h or +2 h). */
function offsetAt(ms: number, timezone: string): number {
  const whole = Math.floor(ms / 1000) * 1000
  return wallAsUtc(wallClock(whole, timezone)) - whole
}

export function zonedToInstant(
  date: LocalDate,
  time: LocalTime,
  timezone: string = HOME_TIMEZONE,
): Date {
  const { year, month, day } = dateParts(date)
  const { hours, minutes } = timeParts(time)
  const wall = Date.UTC(year, month - 1, day, hours, minutes)
  // The offsets in force half a day before and after: on a normal day they
  // are equal; on a clock-change day they differ
  const before = offsetAt(wall - HALF_DAY, timezone)
  const after = offsetAt(wall + HALF_DAY, timezone)
  const candidates = [wall - before, wall - after].filter(
    (instant) => instant + offsetAt(instant, timezone) === wall,
  )
  if (candidates.length > 0) {
    // Twice (October): the first one, still in summer time
    return new Date(Math.min(...candidates))
  }
  // Does not exist (March): moved forward by the jump
  return new Date(wall - before)
}

export interface ZonedDateTime {
  date: LocalDate
  time: LocalTime
}

export function instantToZoned(
  instant: Date | string,
  timezone: string = HOME_TIMEZONE,
): ZonedDateTime {
  const ms =
    typeof instant === 'string' ? Date.parse(instant) : instant.getTime()
  const clock = wallClock(ms, timezone)
  const pad = (value: number) => String(value).padStart(2, '0')
  return {
    date: makeDate(clock.year, clock.month, clock.day),
    time: `${pad(clock.hour)}:${pad(clock.minute)}`,
  }
}

/** Today in the time zone (on a phone abroad, still the household's day). */
export function todayIn(
  timezone: string = HOME_TIMEZONE,
  now: Date = new Date(),
): LocalDate {
  return instantToZoned(now, timezone).date
}
