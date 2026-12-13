// Dates and times as shown on screen, in Italian.

import {
  MONTH_LONG,
  MONTH_SHORT,
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
} from '@/lib/recurrence/describe.ts'
import {
  addDays,
  dateParts,
  weekdayOf,
  type LocalDate,
} from '@/lib/recurrence/localDate.ts'
import { instantToZoned } from '@/lib/recurrence/zoned.ts'
import type { ShownOccurrence } from './occurrences.ts'

/** "lunedì 15 marzo" (with the year when it is not `thisYear`). */
export function dayTitle(date: LocalDate, thisYear?: number): string {
  const { year, month, day } = dateParts(date)
  const base = `${WEEKDAY_LONG[weekdayOf(date)]} ${day} ${MONTH_LONG[month - 1]}`
  return thisYear === undefined || year === thisYear ? base : `${base} ${year}`
}

/** "lun 15 mar" */
export function shortDay(date: LocalDate): string {
  const { month, day } = dateParts(date)
  return `${WEEKDAY_SHORT[weekdayOf(date)]} ${day} ${MONTH_SHORT[month - 1]}`
}

/** "marzo 2027" */
export function monthTitle(date: LocalDate): string {
  const { year, month } = dateParts(date)
  return `${MONTH_LONG[month - 1]} ${year}`
}

/** "15–21 mar 2027", "29 mar – 4 apr 2027", "28 dic 2026 – 3 gen 2027" */
export function rangeTitle(from: LocalDate, to: LocalDate): string {
  const a = dateParts(from)
  const b = dateParts(to)
  if (a.year !== b.year) {
    return `${a.day} ${MONTH_SHORT[a.month - 1]} ${a.year} – ${b.day} ${MONTH_SHORT[b.month - 1]} ${b.year}`
  }
  if (a.month !== b.month) {
    return `${a.day} ${MONTH_SHORT[a.month - 1]} – ${b.day} ${MONTH_SHORT[b.month - 1]} ${b.year}`
  }
  return `${a.day}–${b.day} ${MONTH_SHORT[b.month - 1]} ${b.year}`
}

/** "Oggi", "Domani", "Ieri" or the day. */
export function relativeDay(
  date: LocalDate,
  today: LocalDate,
  thisYear?: number,
): string {
  if (date === today) return `Oggi, ${dayTitle(date, thisYear)}`
  if (date === addDays(today, 1)) return `Domani, ${dayTitle(date, thisYear)}`
  if (date === addDays(today, -1)) return `Ieri, ${dayTitle(date, thisYear)}`
  return dayTitle(date, thisYear)
}

function clock(instant: Date): string {
  return instantToZoned(instant).time
}

/**
 * Time of an occurrence as seen on one day: "09:00–10:00", "Tutto il giorno",
 * "dalle 22:00", "fino alle 08:00" (events over midnight or several days).
 */
export function timeOnDay(occurrence: ShownOccurrence, day: LocalDate): string {
  if (occurrence.allDay) return 'Tutto il giorno'
  const start = occurrence.startAt!
  const end = occurrence.endAt!
  const starts = occurrence.startDate === day
  const ends = occurrence.endDate === day
  if (starts && ends) {
    return start.getTime() === end.getTime()
      ? clock(start)
      : `${clock(start)}–${clock(end)}`
  }
  if (starts) return `dalle ${clock(start)}`
  if (ends) return `fino alle ${clock(end)}`
  return 'Tutto il giorno'
}

/** Whole span of an occurrence: "lun 15 mar, 09:00–10:00", "15–17 mar". */
export function occurrenceSpan(occurrence: ShownOccurrence): string {
  if (occurrence.allDay) {
    return occurrence.startDate === occurrence.endDate
      ? `${shortDay(occurrence.startDate)}, tutto il giorno`
      : `da ${shortDay(occurrence.startDate)} a ${shortDay(occurrence.endDate)}`
  }
  const start = occurrence.startAt!
  const end = occurrence.endAt!
  if (occurrence.startDate === occurrence.endDate) {
    return start.getTime() === end.getTime()
      ? `${shortDay(occurrence.startDate)}, ${clock(start)}`
      : `${shortDay(occurrence.startDate)}, ${clock(start)}–${clock(end)}`
  }
  return `da ${shortDay(occurrence.startDate)} ${clock(start)} a ${shortDay(occurrence.endDate)} ${clock(end)}`
}

/** "lun 4 gen, lun 18 gen e altre 3": the chosen dates from today on. */
export function describeDates(
  dates: readonly LocalDate[],
  today: LocalDate,
): string {
  const next = dates.filter((day) => day >= today)
  if (next.length === 0) return 'Nessuna data nei prossimi giorni'
  const shown = next.slice(0, 6).map(shortDay).join(', ')
  return next.length > 6 ? `${shown} e altre ${next.length - 6}` : shown
}
