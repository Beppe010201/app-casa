// Content of an event template (templates.payload, target_type 'event'),
// version 1. Everything except the day: title, description, color, calendar
// (or, for a project, none: noCalendar, added on 2026-12-16 and missing in
// older contents, read as false),
// all day or time and length, repetition (without its end), "is a project",
// the values of the custom fields and the sections with their items (without
// checks). The day is chosen when the template is used.

import { isLocalTime, addDays, daysBetween } from '../recurrence/localDate.ts'
import type { LocalDate } from '../recurrence/localDate.ts'
import type { Timing } from '../recurrence/expand.ts'
import { parseRRule, withEnd } from '../recurrence/rule.ts'
import { instantToZoned } from '../recurrence/zoned.ts'
import { isHexColor } from '../palette.ts'
import { productKey } from '../shopping/suggestions.ts'
import { readValues, type FieldSpec } from '../fields/fields.ts'
import {
  MAX_SECTIONS,
  sectionDraftSchema,
  type SectionDraft,
} from '../projects/sections.ts'
import { z } from '../zod.ts'
import type { TemplateReadResult } from './common.ts'

export const EVENT_TEMPLATE_SCHEMA_VERSION = 1
/** Longest event: a year (database: 366 days). */
const MAX_DAYS = 367
const MAX_MINUTES = 366 * 24 * 60

const eventPartSchema = z
  .object({
    title: z.string().trim().min(1).max(100),
    description: z.string().trim().min(1).max(2000).nullable(),
    color: z.string().refine(isHexColor).nullable(),
    calendarId: z.uuid().nullable(),
    // Kept too: if the calendar is deleted and created again, found by name
    calendarName: z.string().trim().min(1).max(40).nullable(),
    /** A project without a calendar (then calendarId and calendarName are null). */
    noCalendar: z.boolean().default(false),
    allDay: z.boolean(),
    /** All day: how many days, 1 = one day. */
    days: z.number().int().min(1).max(MAX_DAYS).nullable(),
    /** Timed: start time and length in minutes. */
    startTime: z.string().refine(isLocalTime).nullable(),
    minutes: z.number().int().min(0).max(MAX_MINUTES).nullable(),
    /** Repetition without its end (no UNTIL, no COUNT); null = once. */
    rrule: z
      .string()
      .max(300)
      .refine((rule) => {
        const parts = parseRRule(rule)
        return parts !== null && withEnd(rule, { kind: 'never' }) === rule
      })
      .nullable(),
    isProject: z.boolean(),
  })
  .refine((event) =>
    event.allDay
      ? event.days !== null
      : event.startTime !== null && event.minutes !== null,
  )
  .refine((event) => !event.isProject || event.rrule === null)
  .refine(
    (event) =>
      !event.noCalendar ||
      (event.isProject &&
        event.calendarId === null &&
        event.calendarName === null),
  )

export const eventTemplatePayloadSchema = z
  .object({
    event: eventPartSchema,
    customFields: z.record(z.string(), z.unknown()),
    sections: z.array(sectionDraftSchema).max(MAX_SECTIONS),
  })
  // Sections belong to projects only
  .refine((payload) => payload.event.isProject || payload.sections.length === 0)

export type EventTemplatePayload = z.infer<typeof eventTemplatePayloadSchema>
export type EventTemplatePart = EventTemplatePayload['event']

export function readEventTemplate(
  schemaVersion: number,
  payload: unknown,
): TemplateReadResult<EventTemplatePayload> {
  if (schemaVersion !== EVENT_TEMPLATE_SCHEMA_VERSION) {
    return { ok: false, error: 'unsupported_version' }
  }
  const parsed = eventTemplatePayloadSchema.safeParse(payload)
  return parsed.success
    ? { ok: true, payload: parsed.data }
    : { ok: false, error: 'invalid_content' }
}

interface SourceEvent {
  title: string
  description: string | null
  color: string | null
  /** null: a project without a calendar. */
  calendarId: string | null
  timing: Timing
  rrule: string | null
  isProject: boolean
  customFields: unknown
}

/**
 * "Salva come modello" from an event or a project. Only the values that match
 * the fields of its calendar are kept.
 */
export function templateFromEvent(
  event: SourceEvent,
  calendarName: string | null,
  fields: readonly FieldSpec[],
  sections: readonly SectionDraft[],
): EventTemplatePayload {
  const { timing } = event
  let length: Pick<EventTemplatePart, 'days' | 'startTime' | 'minutes'>
  if (timing.allDay) {
    length = {
      days: daysBetween(timing.startDate, timing.endDate) + 1,
      startTime: null,
      minutes: null,
    }
  } else {
    const start = instantToZoned(timing.startAt, timing.timezone)
    length = {
      days: null,
      startTime: start.time,
      minutes: Math.round(
        (Date.parse(timing.endAt) - Date.parse(timing.startAt)) / 60_000,
      ),
    }
  }
  return eventTemplatePayloadSchema.parse({
    event: {
      title: event.title,
      description: event.description,
      color: event.color,
      calendarId: event.calendarId,
      calendarName: event.calendarId === null ? null : calendarName,
      noCalendar: event.isProject && event.calendarId === null,
      allDay: timing.allDay,
      ...length,
      rrule:
        event.isProject || event.rrule === null
          ? null
          : withEnd(event.rrule, { kind: 'never' }),
      isProject: event.isProject,
    },
    customFields: readValues(fields, event.customFields),
    sections: event.isProject ? sections.slice(0, MAX_SECTIONS) : [],
  })
}

/** Start and end of an event made from a template on `day`. */
export function templateTimes(
  event: EventTemplatePart,
  day: LocalDate,
): {
  allDay: boolean
  startDate: LocalDate
  endDate: LocalDate
  startTime: string | null
  endTime: string | null
} {
  if (event.allDay) {
    return {
      allDay: true,
      startDate: day,
      endDate: addDays(day, (event.days ?? 1) - 1),
      startTime: null,
      endTime: null,
    }
  }
  const [hours, minutes] = (event.startTime ?? '09:00').split(':').map(Number)
  const end = (hours ?? 0) * 60 + (minutes ?? 0) + (event.minutes ?? 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  const minuteOfDay = end % 1440
  return {
    allDay: false,
    startDate: day,
    endDate: addDays(day, Math.floor(end / 1440)),
    startTime: event.startTime ?? '09:00',
    endTime: `${pad(Math.floor(minuteOfDay / 60))}:${pad(minuteOfDay % 60)}`,
  }
}

/**
 * The calendar of an event made from a template: the same one if it is still
 * there, else one with the same name (any case), else none (the form then
 * offers the first one).
 */
export function templateCalendar(
  event: Pick<EventTemplatePart, 'calendarId' | 'calendarName'>,
  calendars: readonly { id: string; name: string }[],
): string | null {
  if (event.calendarId && calendars.some((c) => c.id === event.calendarId)) {
    return event.calendarId
  }
  if (event.calendarName) {
    const key = productKey(event.calendarName)
    return calendars.find((c) => productKey(c.name) === key)?.id ?? null
  }
  return null
}
