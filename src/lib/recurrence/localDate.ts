// Calendar days and wall-clock times without a time zone.
//
// A LocalDate is 'YYYY-MM-DD' (a day as written on a paper calendar), a
// LocalTime is 'HH:MM'. Arithmetic runs on UTC milliseconds, where every day
// is exactly 24 hours long: daylight saving time never shifts a date.

export type LocalDate = string
export type LocalTime = string

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/
const DAY_MS = 86_400_000

export interface DateParts {
  year: number
  /** 1-12 */
  month: number
  day: number
}

/** True for an existing day, e.g. not '2027-02-30'. */
export function isLocalDate(value: string): boolean {
  const match = DATE_RE.exec(value)
  if (!match) return false
  const [year, month, day] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ]
  if (month < 1 || month > 12 || day < 1) return false
  return day <= daysInMonth(year, month)
}

export function isLocalTime(value: string): boolean {
  return TIME_RE.test(value)
}

export function dateParts(date: LocalDate): DateParts {
  const match = DATE_RE.exec(date)
  if (!match) throw new Error(`Invalid date: ${date}`)
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  }
}

export function timeParts(time: LocalTime): { hours: number; minutes: number } {
  const match = TIME_RE.exec(time)
  if (!match) throw new Error(`Invalid time: ${time}`)
  return { hours: Number(match[1]), minutes: Number(match[2]) }
}

export function makeDate(year: number, month: number, day: number): LocalDate {
  return fromUtcMs(Date.UTC(year, month - 1, day))
}

/** Midnight of the day in UTC milliseconds (the day's "floating" value). */
export function toUtcMs(date: LocalDate): number {
  const { year, month, day } = dateParts(date)
  return Date.UTC(year, month - 1, day)
}

export function fromUtcMs(ms: number): LocalDate {
  return new Date(ms).toISOString().slice(0, 10)
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS)
}

/** Days from `from` to `to` (negative when `to` comes first). */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS)
}

/** Day of the week, Monday = 0 … Sunday = 6. */
export function weekdayOf(date: LocalDate): number {
  return (new Date(toUtcMs(date)).getUTCDay() + 6) % 7
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** Same day `months` later; the 31st becomes the last day of a shorter month. */
export function addMonths(date: LocalDate, months: number): LocalDate {
  const { year, month, day } = dateParts(date)
  const index = year * 12 + (month - 1) + months
  const newYear = Math.floor(index / 12)
  const newMonth = (index % 12) + 1
  return makeDate(
    newYear,
    newMonth,
    Math.min(day, daysInMonth(newYear, newMonth)),
  )
}

/** Monday of the week containing the day. */
export function startOfWeek(date: LocalDate): LocalDate {
  return addDays(date, -weekdayOf(date))
}

export function startOfMonth(date: LocalDate): LocalDate {
  const { year, month } = dateParts(date)
  return makeDate(year, month, 1)
}

export function endOfMonth(date: LocalDate): LocalDate {
  const { year, month } = dateParts(date)
  return makeDate(year, month, daysInMonth(year, month))
}

export function minDate(a: LocalDate, b: LocalDate): LocalDate {
  return a <= b ? a : b
}

export function maxDate(a: LocalDate, b: LocalDate): LocalDate {
  return a >= b ? a : b
}
