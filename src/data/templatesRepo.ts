// Templates (table templates) of the three kinds: lists, events, calendars.
// The content is checked with Zod when saved and when read: see
// src/lib/templates/. One repository per kind, same functions:
//
//   templatesRepo          lists (Fase 2)
//   eventTemplatesRepo     events and projects (Fase 5)
//   calendarTemplatesRepo  calendars (Fase 5)

import { newId } from '@/lib/ids.ts'
import {
  CALENDAR_TEMPLATE_SCHEMA_VERSION,
  calendarTemplatePayloadSchema,
  type CalendarTemplatePayload,
} from '@/lib/templates/calendarTemplate.ts'
import type { TemplateKind } from '@/lib/templates/common.ts'
import {
  EVENT_TEMPLATE_SCHEMA_VERSION,
  eventTemplatePayloadSchema,
  type EventTemplatePayload,
} from '@/lib/templates/eventTemplate.ts'
import {
  LIST_TEMPLATE_SCHEMA_VERSION,
  listTemplatePayloadSchema,
  type ListTemplatePayload,
} from '@/lib/templates/listTemplate.ts'
import { z } from '@/lib/zod.ts'
import { DataError, fromDatabaseError } from './errors.ts'
import { parseRow } from './rows.ts'
import {
  TEMPLATE_COLUMNS,
  calendarTemplateRowSchema,
  eventTemplateRowSchema,
  templateRowSchema,
} from './shoppingRows.ts'
import { getSupabase } from './supabaseClient.ts'
import type { TemplateOf } from './types.ts'

export interface NewTemplate<P> {
  householdId: string
  name: string
  description: string | null
  content: P
}

export interface TemplateChanges {
  name?: string
  description?: string | null
}

/** Backwards-compatible names for list templates. */
export type NewListTemplate = NewTemplate<ListTemplatePayload>
export type ListTemplateChanges = TemplateChanges

function repoFor<P>(
  kind: TemplateKind,
  version: number,
  payloadSchema: z.ZodType<P>,
  rowSchema: z.ZodType<TemplateOf<P>>,
) {
  /** Never sends content that would not be readable back. */
  function checkedContent(content: P): P {
    const parsed = payloadSchema.safeParse(content)
    if (!parsed.success) throw new DataError('invalid_request')
    return parsed.data
  }

  async function listAll(householdId: string): Promise<TemplateOf<P>[]> {
    const { data, error } = await getSupabase()
      .from('templates')
      .select(TEMPLATE_COLUMNS)
      .eq('household_id', householdId)
      .eq('target_type', kind)
      .order('name')
    if (error) throw fromDatabaseError(error)
    return parseRow(z.array(rowSchema), data)
  }

  async function create(input: NewTemplate<P>): Promise<TemplateOf<P>> {
    const payload = checkedContent(input.content)
    const { data, error } = await getSupabase()
      .from('templates')
      .insert({
        id: newId(),
        household_id: input.householdId,
        target_type: kind,
        name: input.name,
        description: input.description,
        payload,
        schema_version: version,
      })
      .select(TEMPLATE_COLUMNS)
      .single()
    if (error) throw fromDatabaseError(error)
    return parseRow(rowSchema, data)
  }

  async function update(
    id: string,
    changes: TemplateChanges,
  ): Promise<TemplateOf<P>> {
    const { data, error } = await getSupabase()
      .from('templates')
      .update(changes)
      .eq('id', id)
      .select(TEMPLATE_COLUMNS)
      .maybeSingle()
    if (error) throw fromDatabaseError(error)
    if (data === null) throw new DataError('not_found')
    return parseRow(rowSchema, data)
  }

  /** "Aggiorna il modello": the old content is replaced. */
  async function replaceContent(
    id: string,
    content: P,
  ): Promise<TemplateOf<P>> {
    const payload = checkedContent(content)
    const { data, error } = await getSupabase()
      .from('templates')
      .update({ payload, schema_version: version })
      .eq('id', id)
      .select(TEMPLATE_COLUMNS)
      .maybeSingle()
    if (error) throw fromDatabaseError(error)
    if (data === null) throw new DataError('not_found')
    return parseRow(rowSchema, data)
  }

  /** What was made from it stays (it only loses the link). */
  async function remove(id: string): Promise<void> {
    const { error } = await getSupabase()
      .from('templates')
      .delete()
      .eq('id', id)
    if (error) throw fromDatabaseError(error)
  }

  return { listAll, create, update, replaceContent, remove }
}

export const templatesRepo = repoFor<ListTemplatePayload>(
  'list',
  LIST_TEMPLATE_SCHEMA_VERSION,
  listTemplatePayloadSchema,
  templateRowSchema,
)

export const eventTemplatesRepo = repoFor<EventTemplatePayload>(
  'event',
  EVENT_TEMPLATE_SCHEMA_VERSION,
  eventTemplatePayloadSchema,
  eventTemplateRowSchema,
)

export const calendarTemplatesRepo = repoFor<CalendarTemplatePayload>(
  'calendar',
  CALENDAR_TEMPLATE_SCHEMA_VERSION,
  calendarTemplatePayloadSchema,
  calendarTemplateRowSchema,
)
