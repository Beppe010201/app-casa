import { newId } from '@/lib/ids.ts'
import { z } from '@/lib/zod.ts'
import { CALENDAR_COLUMNS, calendarRowSchema } from './calendarRows.ts'
import { DataError, fromDatabaseError } from './errors.ts'
import { parseRow } from './rows.ts'
import { getSupabase } from './supabaseClient.ts'
import type { Calendar, CalendarVisibility } from './types.ts'

export interface CalendarFields {
  name: string
  icon: string
  color: string
  visibility: CalendarVisibility
  trackDone: boolean
  /** The template it is linked to. Left out = unchanged (or none when new). */
  templateId?: string | null
}

export interface NewCalendar extends CalendarFields {
  householdId: string
  position: number
}

export type CalendarChanges = Partial<CalendarFields>

function toColumns(changes: CalendarChanges): Record<string, unknown> {
  const columns: Record<string, unknown> = {}
  if (changes.name !== undefined) columns.name = changes.name
  if (changes.icon !== undefined) columns.icon = changes.icon
  if (changes.color !== undefined) columns.color = changes.color
  if (changes.visibility !== undefined) columns.visibility = changes.visibility
  if (changes.trackDone !== undefined) columns.track_done = changes.trackDone
  if (changes.templateId !== undefined) columns.template_id = changes.templateId
  return columns
}

/** Calendars the person can see (shared ones and their own private ones). */
async function listAll(householdId: string): Promise<Calendar[]> {
  const { data, error } = await getSupabase()
    .from('calendars')
    .select(CALENDAR_COLUMNS)
    .eq('household_id', householdId)
    .order('position')
    .order('name')
  if (error) throw fromDatabaseError(error)
  return parseRow(z.array(calendarRowSchema), data)
}

/** The database sets the owner of a private calendar. */
async function create(input: NewCalendar): Promise<Calendar> {
  const { data, error } = await getSupabase()
    .from('calendars')
    .insert({
      id: newId(),
      household_id: input.householdId,
      position: input.position,
      ...toColumns(input),
    })
    .select(CALENDAR_COLUMNS)
    .single()
  if (error) throw fromDatabaseError(error)
  return parseRow(calendarRowSchema, data)
}

/**
 * Making a calendar private hides it from the others: the answer is empty
 * only when it was not visible to begin with.
 */
async function update(id: string, changes: CalendarChanges): Promise<Calendar> {
  const { data, error } = await getSupabase()
    .from('calendars')
    .update(toColumns(changes))
    .eq('id', id)
    .select(CALENDAR_COLUMNS)
    .maybeSingle()
  if (error) throw fromDatabaseError(error)
  if (data === null) throw new DataError('not_found')
  return parseRow(calendarRowSchema, data)
}

/** New order (↑ ↓): only the calendars whose position changes. */
async function setPositions(
  entries: readonly { id: string; position: number }[],
): Promise<void> {
  const supabase = getSupabase()
  const results = await Promise.all(
    entries.map((entry) =>
      supabase
        .from('calendars')
        .update({ position: entry.position })
        .eq('id', entry.id),
    ),
  )
  const failed = results.find((result) => result.error)
  if (failed?.error) throw fromDatabaseError(failed.error)
}

/** Deletes the calendar with all its events. */
async function remove(id: string): Promise<void> {
  const { error } = await getSupabase().from('calendars').delete().eq('id', id)
  if (error) throw fromDatabaseError(error)
}

export const calendarsRepo = { listAll, create, update, setPositions, remove }
