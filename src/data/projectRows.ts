// Zod schemas for the rows of Fase 5: custom field definitions, sections of a
// project and their items. Same rules as the other *Rows.ts files.

import { FIELD_TYPES, fieldOptionsSchema } from '@/lib/fields/fields.ts'
import { SECTION_TYPES } from '@/lib/projects/sections.ts'
import { z } from '@/lib/zod.ts'
import { decimal, isoTimestamp } from './shoppingRows.ts'
import type { FieldDefinition, ProjectSection, SectionItem } from './types.ts'

export const FIELD_COLUMNS =
  'id, calendar_id, list_id, key, label, field_type, options, required, position, updated_at'
export const SECTION_COLUMNS =
  'id, event_id, title, section_type, body, position, updated_at'
export const SECTION_ITEM_COLUMNS =
  'id, section_id, text, quantity, unit, checked, checked_by, checked_at, position, created_at, updated_at'

/**
 * A field of a type this version does not know (e.g. "photo", Fase 6) does
 * not parse: lists skip it (see parseSome) instead of failing whole.
 */
export const fieldRowSchema = z
  .object({
    id: z.uuid(),
    calendar_id: z.uuid().nullable(),
    list_id: z.uuid().nullable(),
    key: z.string(),
    label: z.string(),
    field_type: z.enum(FIELD_TYPES),
    // Damaged options read as none (a choice field then shows no choices)
    options: fieldOptionsSchema.catch({}),
    required: z.boolean(),
    position: z.number().int(),
    updated_at: isoTimestamp,
  })
  .transform((row): FieldDefinition => ({
    id: row.id,
    calendarId: row.calendar_id,
    listId: row.list_id,
    key: row.key,
    label: row.label,
    type: row.field_type,
    options: row.options,
    required: row.required,
    position: row.position,
    updatedAt: row.updated_at,
  }))

export const sectionRowSchema = z
  .object({
    id: z.uuid(),
    event_id: z.uuid(),
    title: z.string(),
    section_type: z.enum(SECTION_TYPES),
    body: z.string().nullable(),
    position: z.number().int(),
    updated_at: isoTimestamp,
  })
  .transform((row): ProjectSection => ({
    id: row.id,
    eventId: row.event_id,
    title: row.title,
    type: row.section_type,
    body: row.body,
    position: row.position,
    updatedAt: row.updated_at,
  }))

export const sectionItemRowSchema = z
  .object({
    id: z.uuid(),
    section_id: z.uuid(),
    text: z.string(),
    quantity: decimal.nullable(),
    unit: z.string().nullable(),
    checked: z.boolean(),
    checked_by: z.uuid().nullable(),
    checked_at: isoTimestamp.nullable(),
    position: z.number().int(),
    created_at: isoTimestamp,
    updated_at: isoTimestamp,
  })
  .transform((row): SectionItem => ({
    id: row.id,
    sectionId: row.section_id,
    text: row.text,
    quantity: row.quantity,
    unit: row.unit,
    checked: row.checked,
    checkedBy: row.checked_by,
    checkedAt: row.checked_at,
    position: row.position,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))

/** The rows that parse; the others (e.g. from a newer version) are skipped. */
export function parseSome<T>(schema: z.ZodType<T>, data: unknown): T[] {
  if (!Array.isArray(data)) return []
  return data.flatMap((row) => {
    const parsed = schema.safeParse(row)
    return parsed.success ? [parsed.data] : []
  })
}
