// Zod schemas for the calendar rows (Fase 3): the same schemas read the answer
// of a query and the record of a realtime event.

import type { Timing } from '@/lib/recurrence/expand.ts'
import { isLocalDate } from '@/lib/recurrence/localDate.ts'
import { z } from '@/lib/zod.ts'
import { isoTimestamp, jsonObject } from './shoppingRows.ts'
import type {
  Calendar,
  CalendarEvent,
  EventException,
  OccurrenceStatus,
  WasteType,
} from './types.ts'

// Columns read by the app (never created_by: not needed on screen)
export const CALENDAR_COLUMNS =
  'id, name, icon, color, position, visibility, kind, owner_id, track_done, template_id, updated_at'
export const EVENT_COLUMNS =
  'id, calendar_id, title, description, color, all_day, start_at, end_at, start_date, end_date, timezone, rrule, rdates, waste_type_id, is_project, custom_fields, template_id, created_at, updated_at'
export const EXCEPTION_COLUMNS =
  'id, event_id, occurrence_key, action, new_start_at, new_end_at, new_start_date, new_end_date, updated_at'
export const STATUS_COLUMNS =
  'id, event_id, occurrence_key, done, done_by, done_at, updated_at'
export const WASTE_TYPE_COLUMNS =
  'id, name, icon, color, instructions, position, updated_at'

const localDate = z.string().refine(isLocalDate)

export const calendarRowSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    icon: z.string(),
    color: z.string(),
    position: z.number().int(),
    visibility: z.enum(['shared', 'private']),
    // A kind added later reads as a standard calendar
    kind: z
      .string()
      .transform((kind) => (kind === 'waste' ? 'waste' : 'standard')),
    owner_id: z.uuid().nullable(),
    track_done: z.boolean(),
    template_id: z.uuid().nullable(),
    updated_at: isoTimestamp,
  })
  .transform((row): Calendar => ({
    id: row.id,
    name: row.name,
    icon: row.icon,
    color: row.color,
    position: row.position,
    visibility: row.visibility,
    kind: row.kind,
    ownerId: row.owner_id,
    trackDone: row.track_done,
    templateId: row.template_id,
    updatedAt: row.updated_at,
  }))

interface TimingColumns {
  start_at: string | null
  end_at: string | null
  start_date: string | null
  end_date: string | null
}

/** Days or instants, as the database guarantees (one way only). */
function toTiming(
  allDay: boolean,
  columns: TimingColumns,
  timezone: string,
): Timing | null {
  if (allDay) {
    if (!columns.start_date || !columns.end_date) return null
    return {
      allDay: true,
      startDate: columns.start_date,
      endDate: columns.end_date,
    }
  }
  if (!columns.start_at || !columns.end_at) return null
  return {
    allDay: false,
    startAt: columns.start_at,
    endAt: columns.end_at,
    timezone,
  }
}

export const eventRowSchema = z
  .object({
    id: z.uuid(),
    calendar_id: z.uuid().nullable(),
    title: z.string(),
    description: z.string().nullable(),
    color: z.string().nullable(),
    all_day: z.boolean(),
    start_at: isoTimestamp.nullable(),
    end_at: isoTimestamp.nullable(),
    start_date: localDate.nullable(),
    end_date: localDate.nullable(),
    timezone: z.string(),
    rrule: z.string().nullable(),
    rdates: z.array(localDate).nullable(),
    waste_type_id: z.uuid().nullable(),
    is_project: z.boolean(),
    custom_fields: jsonObject,
    template_id: z.uuid().nullable(),
    created_at: isoTimestamp,
    updated_at: isoTimestamp,
  })
  .transform((row, ctx): CalendarEvent => {
    const timing = toTiming(row.all_day, row, row.timezone)
    if (!timing) {
      ctx.addIssue({ code: 'custom', message: 'inconsistent times' })
      return z.NEVER
    }
    return {
      id: row.id,
      calendarId: row.calendar_id,
      title: row.title,
      description: row.description,
      color: row.color,
      timing,
      rrule: row.rrule,
      rdates: row.rdates,
      wasteTypeId: row.waste_type_id,
      isProject: row.is_project,
      customFields: row.custom_fields,
      templateId: row.template_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }
  })

export const exceptionRowSchema = z
  .object({
    id: z.uuid(),
    event_id: z.uuid(),
    occurrence_key: localDate,
    action: z.enum(['cancelled', 'moved']),
    new_start_at: isoTimestamp.nullable(),
    new_end_at: isoTimestamp.nullable(),
    new_start_date: localDate.nullable(),
    new_end_date: localDate.nullable(),
    updated_at: isoTimestamp,
  })
  .transform((row, ctx): EventException => {
    const base = {
      id: row.id,
      eventId: row.event_id,
      occurrenceKey: row.occurrence_key,
      updatedAt: row.updated_at,
    }
    if (row.action === 'cancelled') return { ...base, action: 'cancelled' }
    const timing = toTiming(
      row.new_start_date !== null,
      {
        start_at: row.new_start_at,
        end_at: row.new_end_at,
        start_date: row.new_start_date,
        end_date: row.new_end_date,
      },
      // A moved timed occurrence keeps the household's time zone
      'Europe/Rome',
    )
    if (!timing) {
      ctx.addIssue({ code: 'custom', message: 'moved without times' })
      return z.NEVER
    }
    return { ...base, action: 'moved', timing }
  })

export const statusRowSchema = z
  .object({
    id: z.uuid(),
    event_id: z.uuid(),
    occurrence_key: localDate,
    done: z.boolean(),
    done_by: z.uuid().nullable(),
    done_at: isoTimestamp.nullable(),
    updated_at: isoTimestamp,
  })
  .transform((row): OccurrenceStatus => ({
    id: row.id,
    eventId: row.event_id,
    occurrenceKey: row.occurrence_key,
    done: row.done,
    doneBy: row.done_by,
    doneAt: row.done_at,
    updatedAt: row.updated_at,
  }))

export const wasteTypeRowSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    icon: z.string(),
    color: z.string(),
    instructions: z.string().nullable(),
    position: z.number().int(),
    updated_at: isoTimestamp,
  })
  .transform((row): WasteType => ({
    id: row.id,
    name: row.name,
    icon: row.icon,
    color: row.color,
    instructions: row.instructions,
    position: row.position,
    updatedAt: row.updated_at,
  }))

/** Column names of the database for start and end. */
export function timingColumns(timing: Timing) {
  return timing.allDay
    ? {
        all_day: true,
        start_date: timing.startDate,
        end_date: timing.endDate,
        start_at: null,
        end_at: null,
      }
    : {
        all_day: false,
        start_at: timing.startAt,
        end_at: timing.endAt,
        start_date: null,
        end_date: null,
        timezone: timing.timezone,
      }
}
