// Realtime for the calendars: same rules as shoppingRealtime.ts.
//
// RLS applies: a private calendar and its events reach only the owner.
// Deletions arrive as bare ids (the screen ignores ids it does not know).
// When a calendar becomes private, or an event moves into a private calendar,
// the other person receives nothing: it disappears at the next read
// (docs/DECISIONI.md). Every time the channel becomes "live" the screen reads
// the data again.

import { newId } from '@/lib/ids.ts'
import type { z } from '@/lib/zod.ts'
import {
  calendarRowSchema,
  eventRowSchema,
  exceptionRowSchema,
  statusRowSchema,
  wasteTypeRowSchema,
} from './calendarRows.ts'
import {
  fieldRowSchema,
  sectionItemRowSchema,
  sectionRowSchema,
} from './projectRows.ts'
import type { RealtimeStatus } from './shoppingRealtime.ts'
import { getSupabase } from './supabaseClient.ts'
import type {
  Calendar,
  CalendarEvent,
  EventException,
  FieldDefinition,
  OccurrenceStatus,
  ProjectSection,
  SectionItem,
  WasteType,
} from './types.ts'

interface RowTypes {
  calendars: Calendar
  events: CalendarEvent
  exceptions: EventException
  statuses: OccurrenceStatus
  wasteTypes: WasteType
  /** All custom fields (the calendars use those of the calendars). */
  fields: FieldDefinition
  sections: ProjectSection
  sectionItems: SectionItem
}

export type CalendarTable = keyof RowTypes

export type CalendarChange = {
  [T in CalendarTable]:
    | { table: T; kind: 'upsert'; row: RowTypes[T] }
    | { table: T; kind: 'delete'; id: string }
}[CalendarTable]

export interface CalendarRealtimeHandlers {
  onChange: (change: CalendarChange) => void
  onStatus?: (status: RealtimeStatus) => void
}

const SOURCES: {
  table: CalendarTable
  dbTable: string
  schema: z.ZodType<RowTypes[CalendarTable]>
}[] = [
  { table: 'calendars', dbTable: 'calendars', schema: calendarRowSchema },
  { table: 'events', dbTable: 'events', schema: eventRowSchema },
  {
    table: 'exceptions',
    dbTable: 'event_exceptions',
    schema: exceptionRowSchema,
  },
  { table: 'statuses', dbTable: 'occurrence_status', schema: statusRowSchema },
  { table: 'wasteTypes', dbTable: 'waste_types', schema: wasteTypeRowSchema },
  { table: 'fields', dbTable: 'field_definitions', schema: fieldRowSchema },
  { table: 'sections', dbTable: 'project_sections', schema: sectionRowSchema },
  {
    table: 'sectionItems',
    dbTable: 'section_items',
    schema: sectionItemRowSchema,
  },
]

interface ChangePayload {
  eventType: string
  new: Record<string, unknown>
  old: Record<string, unknown>
}

/** Turns one realtime event into a change for the screen, or null to ignore it. */
export function toCalendarChange(
  table: CalendarTable,
  schema: z.ZodType<RowTypes[CalendarTable]>,
  householdId: string,
  payload: ChangePayload,
): CalendarChange | null {
  if (payload.eventType === 'DELETE') {
    const id = payload.old?.id
    return typeof id === 'string'
      ? ({ table, kind: 'delete', id } as CalendarChange)
      : null
  }
  if (payload.eventType !== 'INSERT' && payload.eventType !== 'UPDATE') {
    return null
  }
  if (payload.new?.household_id !== householdId) return null
  const parsed = schema.safeParse(payload.new)
  return parsed.success
    ? ({ table, kind: 'upsert', row: parsed.data } as CalendarChange)
    : null
}

/** Starts listening; the returned function stops. */
function subscribe(
  householdId: string,
  handlers: CalendarRealtimeHandlers,
): () => void {
  const supabase = getSupabase()
  let stopped = false
  let channel = supabase.channel(`calendars-${newId()}`)

  for (const source of SOURCES) {
    const deliver = (payload: ChangePayload) => {
      if (stopped) return
      const change = toCalendarChange(
        source.table,
        source.schema,
        householdId,
        payload,
      )
      if (change) handlers.onChange(change)
    }
    const base = { schema: 'public', table: source.dbTable }
    const filter = `household_id=eq.${householdId}`
    channel = channel
      .on('postgres_changes', { ...base, event: 'INSERT', filter }, deliver)
      .on('postgres_changes', { ...base, event: 'UPDATE', filter }, deliver)
      .on('postgres_changes', { ...base, event: 'DELETE' }, deliver)
  }

  channel.subscribe((status) => {
    if (stopped) return
    handlers.onStatus?.(status === 'SUBSCRIBED' ? 'live' : 'offline')
  })

  return () => {
    stopped = true
    void supabase.removeChannel(channel)
  }
}

export const calendarRealtime = { subscribe }
