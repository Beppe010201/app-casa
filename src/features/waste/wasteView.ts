// What the Differenziata section shows, as pure functions (tested without a
// screen): the collections of the waste calendar and the text of a rule.

import type { Calendar, CalendarEvent } from '@/data/types.ts'
import { describeDates, shortDay } from '@/features/calendar/format.ts'
import {
  occurrencesBetween,
  type CalendarRows,
  type ShownOccurrence,
} from '@/features/calendar/occurrences.ts'
import { describeRRule } from '@/lib/recurrence/describe.ts'
import { seriesStartDate } from '@/lib/recurrence/expand.ts'
import type { LocalDate } from '@/lib/recurrence/localDate.ts'

/** Days shown in "Prossime raccolte" (today and tomorrow included). */
export const UPCOMING_DAYS = 14
/** How far the next date of a type is looked for. */
export const NEXT_DATE_DAYS = 366

/** The collections of the waste calendar, whatever the calendar filter. */
export function wasteOccurrences(
  rows: CalendarRows,
  wasteCalendar: Calendar,
  from: LocalDate,
  to: LocalDate,
): ShownOccurrence[] {
  return occurrencesBetween(
    { ...rows, calendars: [wasteCalendar] },
    [],
    from,
    to,
  ).filter((occurrence) => occurrence.event.wasteTypeId !== null)
}

/** "Ogni settimana, lunedì", the chosen dates or the one day of a rule. */
export function describeRule(event: CalendarEvent, today: LocalDate): string {
  if (event.rrule) return describeRRule(event.rrule, seriesStartDate(event))
  if (event.rdates) return `Date scelte: ${describeDates(event.rdates, today)}`
  return `Solo ${shortDay(seriesStartDate(event))}`
}
