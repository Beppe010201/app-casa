// From the wall clock of a time zone to an exact instant and back,
// daylight saving time included (@date-fns/tz).
//
// The two nights of the clock change:
// * last Sunday of March, 02:00-02:59 does not exist: 02:30 becomes 03:30;
// * last Sunday of October, 02:00-02:59 happens twice: the first one (summer
//   time) is used.

import { TZDate } from '@date-fns/tz'
import {
  dateParts,
  makeDate,
  timeParts,
  type LocalDate,
  type LocalTime,
} from './localDate.ts'

/** Time zone of the household (CLAUDE.md 5.4). */
export const HOME_TIMEZONE = 'Europe/Rome'

export function zonedToInstant(
  date: LocalDate,
  time: LocalTime,
  timezone: string = HOME_TIMEZONE,
): Date {
  const { year, month, day } = dateParts(date)
  const { hours, minutes } = timeParts(time)
  return new Date(
    new TZDate(year, month - 1, day, hours, minutes, timezone).getTime(),
  )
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
  const zoned = new TZDate(ms, timezone)
  const pad = (value: number) => String(value).padStart(2, '0')
  return {
    date: makeDate(zoned.getFullYear(), zoned.getMonth() + 1, zoned.getDate()),
    time: `${pad(zoned.getHours())}:${pad(zoned.getMinutes())}`,
  }
}

/** Today in the time zone (on a phone abroad, still the household's day). */
export function todayIn(
  timezone: string = HOME_TIMEZONE,
  now: Date = new Date(),
): LocalDate {
  return instantToZoned(now, timezone).date
}
