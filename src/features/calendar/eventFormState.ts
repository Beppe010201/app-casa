// Starting values of the event form, and the small automatic adjustments made
// while typing (pure functions, tested without a screen).

import type { Calendar, CalendarEvent } from '@/data/types.ts'
import { inputsFromValues, type FieldSpec } from '@/lib/fields/fields.ts'
import type { Timing } from '@/lib/recurrence/expand.ts'
import { monthlyChoices } from '@/lib/recurrence/describe.ts'
import {
  addDays,
  daysBetween,
  isLocalDate,
  weekdayOf,
  type LocalDate,
} from '@/lib/recurrence/localDate.ts'
import { repeatFromRRule } from '@/lib/recurrence/rule.ts'
import { instantToZoned } from '@/lib/recurrence/zoned.ts'
import { sortCategories } from '@/lib/shopping/grouping.ts'
import type { EventFormState } from '@/lib/validation/eventForms.ts'

const DEFAULT_START = '09:00'
const DEFAULT_END = '10:00'

/** Calendars where events are created freely (not the waste one). */
export function standardCalendars(calendars: readonly Calendar[]): Calendar[] {
  return sortCategories(calendars.filter((c) => c.kind === 'standard'))
}

/** Form for a new event on `day`, in the first calendar. */
export function newEventForm(
  day: LocalDate,
  calendars: readonly Calendar[],
): EventFormState {
  return {
    title: '',
    calendarId: standardCalendars(calendars)[0]?.id ?? '',
    wasteTypeId: '',
    color: '',
    description: '',
    allDay: false,
    startDate: day,
    startTime: DEFAULT_START,
    endDate: day,
    endTime: DEFAULT_END,
    frequency: 'none',
    dates: [],
    interval: '1',
    weekdays: [weekdayOf(day)],
    monthlyMode: 'day',
    endKind: 'never',
    until: '',
    count: '10',
    fields: {},
  }
}

/**
 * Form for a new collection rule of a waste type: all day, every week on the
 * weekday of `day`.
 */
export function newWasteRuleForm(
  day: LocalDate,
  wasteCalendarId: string,
  wasteTypeId: string,
): EventFormState {
  return {
    ...newEventForm(day, []),
    calendarId: wasteCalendarId,
    wasteTypeId,
    allDay: true,
    frequency: 'weekly',
  }
}

/**
 * Form for an existing event, showing the occurrence opened; `fields`: the
 * custom fields of its calendar.
 */
export function editEventForm(
  event: CalendarEvent,
  shown: Timing,
  fields: readonly FieldSpec[] = [],
): EventFormState {
  const times = timingFields(shown)
  const repeat = event.rrule ? repeatFromRRule(event.rrule) : null
  return {
    title: event.wasteTypeId ? '' : event.title,
    calendarId: event.calendarId ?? '',
    wasteTypeId: event.wasteTypeId ?? '',
    color: event.wasteTypeId ? '' : (event.color ?? ''),
    description: event.description ?? '',
    allDay: shown.allDay,
    ...times,
    frequency: event.rdates ? 'dates' : (repeat?.frequency ?? 'none'),
    dates: event.rdates ?? [],
    interval: String(repeat?.interval ?? 1),
    weekdays: repeat?.weekdays.length
      ? repeat.weekdays
      : [weekdayOf(times.startDate)],
    monthlyMode: repeat?.monthlyMode ?? 'day',
    endKind: repeat?.end.kind ?? 'never',
    until: repeat?.end.kind === 'until' ? repeat.end.date : '',
    count: repeat?.end.kind === 'count' ? String(repeat.end.count) : '10',
    fields: inputsFromValues(fields, event.customFields),
  }
}

function timingFields(timing: Timing) {
  if (timing.allDay) {
    return {
      startDate: timing.startDate,
      endDate: timing.endDate,
      startTime: DEFAULT_START,
      endTime: DEFAULT_END,
    }
  }
  const start = instantToZoned(timing.startAt, timing.timezone)
  const end = instantToZoned(timing.endAt, timing.timezone)
  return {
    startDate: start.date,
    startTime: start.time,
    endDate: end.date,
    endTime: end.time,
  }
}

function minutes(time: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time)
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}

function clock(total: number): string {
  const bounded = Math.min(total, 23 * 60 + 59)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(bounded / 60))}:${pad(bounded % 60)}`
}

/**
 * A change of one field, with what follows from it:
 * - a new start day moves the end day by the same amount (same length);
 * - a later start time on the same day keeps the end after it (+1 hour);
 * - a weekly repetition on the old start weekday only follows the new one;
 * - a monthly choice not valid for the new start day goes back to "day".
 */
export function changeField<K extends keyof EventFormState>(
  form: EventFormState,
  field: K,
  value: EventFormState[K],
): EventFormState {
  const next = { ...form, [field]: value }

  // The first chosen date: the day shown in the form
  if (
    field === 'frequency' &&
    value === 'dates' &&
    form.dates.length === 0 &&
    isLocalDate(form.startDate)
  ) {
    next.dates = [form.startDate]
  }

  if (
    field === 'startDate' &&
    typeof value === 'string' &&
    isLocalDate(value) &&
    isLocalDate(form.startDate)
  ) {
    const oldStart = form.startDate
    if (isLocalDate(form.endDate)) {
      next.endDate = addDays(form.endDate, daysBetween(oldStart, value))
    }
    if (
      form.weekdays.length === 1 &&
      form.weekdays[0] === weekdayOf(oldStart)
    ) {
      next.weekdays = [weekdayOf(value)]
    }
    if (!monthlyChoices(value).some((c) => c.mode === form.monthlyMode)) {
      next.monthlyMode = 'day'
    }
  }

  if (field === 'startTime' && typeof value === 'string') {
    const start = minutes(value)
    const end = minutes(form.endTime)
    const oldStart = minutes(form.startTime)
    if (start !== null && end !== null && form.startDate === form.endDate) {
      if (oldStart !== null && end > oldStart) {
        // Same length as before
        next.endTime = clock(start + (end - oldStart))
      } else if (end <= start) {
        next.endTime = clock(start + 60)
      }
    }
  }

  return next
}
