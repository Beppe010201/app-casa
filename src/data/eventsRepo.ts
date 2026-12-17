import type { Timing } from '@/lib/recurrence/expand.ts'
import { newId } from '@/lib/ids.ts'
import { z } from '@/lib/zod.ts'
import {
  EVENT_COLUMNS,
  EXCEPTION_COLUMNS,
  STATUS_COLUMNS,
  eventRowSchema,
  exceptionRowSchema,
  statusRowSchema,
  timingColumns,
} from './calendarRows.ts'
import { DataError, fromDatabaseError } from './errors.ts'
import { parseRow } from './rows.ts'
import { getSupabase } from './supabaseClient.ts'
import type {
  CalendarEvent,
  EventException,
  OccurrenceStatus,
} from './types.ts'

export interface EventFields {
  /** null only for a project (the database refuses it otherwise). */
  calendarId: string | null
  title: string
  description: string | null
  /** null = the color of the calendar. */
  color: string | null
  timing: Timing
  rrule: string | null
  /** Chosen dates, in order; null = none. */
  rdates: string[] | null
  /**
   * Waste calendar only (required there). The database copies the type's
   * name and color into the title and color.
   */
  wasteTypeId: string | null
  /** A project (never repeats). Left out = unchanged (or false when new). */
  isProject?: boolean
  /** Values of the custom fields. Left out = unchanged (or none when new). */
  customFields?: Record<string, unknown>
  /** The template it is linked to. Left out = unchanged (or none when new). */
  templateId?: string | null
}

export interface NewEvent extends EventFields {
  householdId: string
  /** Chosen by the app when needed (e.g. to copy exceptions to it). */
  id?: string
}

export type EventChanges = Partial<EventFields>

function toColumns(changes: EventChanges): Record<string, unknown> {
  const columns: Record<string, unknown> = {}
  if (changes.calendarId !== undefined) columns.calendar_id = changes.calendarId
  if (changes.title !== undefined) columns.title = changes.title
  if (changes.description !== undefined)
    columns.description = changes.description
  if (changes.color !== undefined) columns.color = changes.color
  if (changes.timing !== undefined)
    Object.assign(columns, timingColumns(changes.timing))
  if (changes.rrule !== undefined) columns.rrule = changes.rrule
  if (changes.rdates !== undefined) columns.rdates = changes.rdates
  if (changes.wasteTypeId !== undefined)
    columns.waste_type_id = changes.wasteTypeId
  if (changes.isProject !== undefined) columns.is_project = changes.isProject
  if (changes.customFields !== undefined)
    columns.custom_fields = changes.customFields
  if (changes.templateId !== undefined) columns.template_id = changes.templateId
  return columns
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

/**
 * All events the person can see. Repeating events must be read whole to
 * compute their occurrences, so there is no date filter: a household has
 * at most a few hundred events.
 */
async function listAll(householdId: string): Promise<CalendarEvent[]> {
  const { data, error } = await getSupabase()
    .from('events')
    .select(EVENT_COLUMNS)
    .eq('household_id', householdId)
    .order('created_at')
  if (error) throw fromDatabaseError(error)
  return parseRow(z.array(eventRowSchema), data)
}

async function create(input: NewEvent): Promise<CalendarEvent> {
  const { data, error } = await getSupabase()
    .from('events')
    .insert({
      id: input.id ?? newId(),
      household_id: input.householdId,
      ...toColumns(input),
    })
    .select(EVENT_COLUMNS)
    .single()
  if (error) throw fromDatabaseError(error)
  return parseRow(eventRowSchema, data)
}

async function update(
  id: string,
  changes: EventChanges,
): Promise<CalendarEvent> {
  const { data, error } = await getSupabase()
    .from('events')
    .update(toColumns(changes))
    .eq('id', id)
    .select(EVENT_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(eventRowSchema, data)
}

/** Deletes the event with its exceptions and "done". */
async function remove(id: string): Promise<void> {
  const { error } = await getSupabase().from('events').delete().eq('id', id)
  if (error) throw fromDatabaseError(error)
}

// ---------------------------------------------------------------------------
// Exceptions: one occurrence cancelled or moved
// ---------------------------------------------------------------------------

async function listExceptions(householdId: string): Promise<EventException[]> {
  const { data, error } = await getSupabase()
    .from('event_exceptions')
    .select(EXCEPTION_COLUMNS)
    .eq('household_id', householdId)
  if (error) throw fromDatabaseError(error)
  return parseRow(z.array(exceptionRowSchema), data)
}

export type ExceptionChange =
  { action: 'cancelled' } | { action: 'moved'; timing: Timing }

function exceptionColumns(change: ExceptionChange) {
  if (change.action === 'cancelled') {
    return {
      action: 'cancelled',
      new_start_at: null,
      new_end_at: null,
      new_start_date: null,
      new_end_date: null,
    }
  }
  const { timing } = change
  return timing.allDay
    ? {
        action: 'moved',
        new_start_at: null,
        new_end_at: null,
        new_start_date: timing.startDate,
        new_end_date: timing.endDate,
      }
    : {
        action: 'moved',
        new_start_at: timing.startAt,
        new_end_at: timing.endAt,
        new_start_date: null,
        new_end_date: null,
      }
}

/**
 * Sets the exception of one occurrence (one per occurrence): changes the
 * existing one, or adds it. Two steps instead of an "upsert", which would
 * need the right to change every column.
 */
async function setException(
  householdId: string,
  eventId: string,
  occurrenceKey: string,
  change: ExceptionChange,
): Promise<EventException> {
  const supabase = getSupabase()
  const columns = exceptionColumns(change)
  const updateExisting = () =>
    supabase
      .from('event_exceptions')
      .update(columns)
      .eq('event_id', eventId)
      .eq('occurrence_key', occurrenceKey)
      .select(EXCEPTION_COLUMNS)
      .maybeSingle()

  const updated = await updateExisting()
  if (updated.error) throw fromDatabaseError(updated.error)
  if (updated.data !== null) return parseRow(exceptionRowSchema, updated.data)

  const inserted = await supabase
    .from('event_exceptions')
    .insert({
      id: newId(),
      household_id: householdId,
      event_id: eventId,
      occurrence_key: occurrenceKey,
      ...columns,
    })
    .select(EXCEPTION_COLUMNS)
    .single()
  if (!inserted.error) return parseRow(exceptionRowSchema, inserted.data)
  const error = fromDatabaseError(inserted.error)
  // Added a moment ago on another device: change that one
  if (error.code !== 'already_exists') throw error
  const again = await updateExisting()
  if (again.error) throw fromDatabaseError(again.error)
  if (again.data === null) throw new DataError('not_found')
  return parseRow(exceptionRowSchema, again.data)
}

/** The occurrence goes back to the series (e.g. "Ripristina"). */
async function removeException(id: string): Promise<void> {
  const { error } = await getSupabase()
    .from('event_exceptions')
    .delete()
    .eq('id', id)
  if (error) throw fromDatabaseError(error)
}

// ---------------------------------------------------------------------------
// "Done" for one occurrence
// ---------------------------------------------------------------------------

async function listStatuses(householdId: string): Promise<OccurrenceStatus[]> {
  const { data, error } = await getSupabase()
    .from('occurrence_status')
    .select(STATUS_COLUMNS)
    .eq('household_id', householdId)
  if (error) throw fromDatabaseError(error)
  return parseRow(z.array(statusRowSchema), data)
}

export interface DoneInput {
  householdId: string
  eventId: string
  occurrenceKey: string
  done: boolean
  /** Chosen by the app when the change may be sent again (offline queue). */
  id?: string
}

/**
 * Marks an occurrence done or not done: who and when are written by the
 * database. Sending it twice gives the same result (offline queue).
 */
async function setDone(input: DoneInput): Promise<OccurrenceStatus> {
  const supabase = getSupabase()
  const updateExisting = () =>
    supabase
      .from('occurrence_status')
      .update({ done: input.done })
      .eq('event_id', input.eventId)
      .eq('occurrence_key', input.occurrenceKey)
      .select(STATUS_COLUMNS)
      .maybeSingle()

  const updated = await updateExisting()
  if (updated.error) throw fromDatabaseError(updated.error)
  if (updated.data !== null) return parseRow(statusRowSchema, updated.data)

  const inserted = await supabase
    .from('occurrence_status')
    .insert({
      id: input.id ?? newId(),
      household_id: input.householdId,
      event_id: input.eventId,
      occurrence_key: input.occurrenceKey,
      done: input.done,
    })
    .select(STATUS_COLUMNS)
    .single()
  if (!inserted.error) return parseRow(statusRowSchema, inserted.data)
  const error = fromDatabaseError(inserted.error)
  if (error.code !== 'already_exists') throw error
  const again = await updateExisting()
  if (again.error) throw fromDatabaseError(again.error)
  if (again.data === null) throw new DataError('not_found')
  return parseRow(statusRowSchema, again.data)
}

export const eventsRepo = {
  listAll,
  create,
  update,
  remove,
  listExceptions,
  setException,
  removeException,
  listStatuses,
  setDone,
}
