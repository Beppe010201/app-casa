// Zod schemas for the shopping list rows (Fase 2). The same schemas read the
// answer of a query and the record of a realtime event, so both become exactly
// the same objects.

import { z } from '@/lib/zod.ts'
import { readCalendarTemplate } from '@/lib/templates/calendarTemplate.ts'
import type { TemplateReadResult } from '@/lib/templates/common.ts'
import { readEventTemplate } from '@/lib/templates/eventTemplate.ts'
import { readListTemplate } from '@/lib/templates/listTemplate.ts'
import type {
  CalendarTemplate,
  EventTemplate,
  ListItem,
  ListTemplate,
  Product,
  ShoppingCategory,
  ShoppingList,
  TemplateOf,
} from './types.ts'

/** jsonb objects (custom fields): anything else reads as empty. */
export const jsonObject = z
  .unknown()
  .transform((value): Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {},
  )

/**
 * Any timestamp Postgres may send ("2026-12-08T19:46:54.123456+00:00", or
 * "2026-12-08 19:46:54.123456+00") becomes one ISO text in UTC.
 */
export function normalizeTimestamp(value: string): string | null {
  const text = value
    .trim()
    .replace(' ', 'T')
    .replace(/(\.\d{3})\d+/, '$1')
    .replace(/([+-]\d{2})$/, '$1:00')
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export const isoTimestamp = z.string().transform((value, ctx) => {
  const normalized = normalizeTimestamp(value)
  if (normalized === null) {
    ctx.addIssue({ code: 'custom', message: 'invalid timestamp' })
    return z.NEVER
  }
  return normalized
})

/** numeric columns: a JSON number, or a text in case the sender keeps precision. */
export const decimal = z
  .union([
    z.number(),
    z
      .string()
      .regex(/^\d+(\.\d+)?$/)
      .transform(Number),
  ])
  .pipe(z.number())

// Columns read by the app (never created_by: not needed on screen)
export const CATEGORY_COLUMNS = 'id, name, icon, color, position, updated_at'
export const LIST_COLUMNS =
  'id, name, kind, template_id, archived, position, created_at, updated_at'
export const ITEM_COLUMNS =
  'id, list_id, name, quantity, unit, category_id, product_id, note, checked, checked_by, checked_at, position, custom_fields, created_at, updated_at'
export const PRODUCT_COLUMNS =
  'id, name, category_id, default_quantity, default_unit, use_count, last_used_at, updated_at'
export const TEMPLATE_COLUMNS =
  'id, name, description, payload, schema_version, updated_at'

export const categoryRowSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    icon: z.string(),
    color: z.string(),
    position: z.number().int(),
    updated_at: isoTimestamp,
  })
  .transform((row): ShoppingCategory => ({
    id: row.id,
    name: row.name,
    icon: row.icon,
    color: row.color,
    position: row.position,
    updatedAt: row.updated_at,
  }))

export const listRowSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    kind: z.enum(['shopping', 'checklist', 'generic']),
    template_id: z.uuid().nullable(),
    archived: z.boolean(),
    position: z.number().int(),
    created_at: isoTimestamp,
    updated_at: isoTimestamp,
  })
  .transform((row): ShoppingList => ({
    id: row.id,
    name: row.name,
    kind: row.kind,
    templateId: row.template_id,
    archived: row.archived,
    position: row.position,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))

export const itemRowSchema = z
  .object({
    id: z.uuid(),
    list_id: z.uuid(),
    name: z.string(),
    quantity: decimal.nullable(),
    unit: z.string().nullable(),
    category_id: z.uuid().nullable(),
    product_id: z.uuid().nullable(),
    note: z.string().nullable(),
    checked: z.boolean(),
    checked_by: z.uuid().nullable(),
    checked_at: isoTimestamp.nullable(),
    position: z.number().int(),
    custom_fields: jsonObject,
    created_at: isoTimestamp,
    updated_at: isoTimestamp,
  })
  .transform((row): ListItem => ({
    id: row.id,
    listId: row.list_id,
    name: row.name,
    quantity: row.quantity,
    unit: row.unit,
    categoryId: row.category_id,
    productId: row.product_id,
    note: row.note,
    checked: row.checked,
    checkedBy: row.checked_by,
    checkedAt: row.checked_at,
    position: row.position,
    customFields: row.custom_fields,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))

export const productRowSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    category_id: z.uuid().nullable(),
    default_quantity: decimal.nullable(),
    default_unit: z.string().nullable(),
    use_count: z.number().int(),
    last_used_at: isoTimestamp.nullable(),
    updated_at: isoTimestamp,
  })
  .transform((row): Product => ({
    id: row.id,
    name: row.name,
    categoryId: row.category_id,
    defaultQuantity: row.default_quantity,
    defaultUnit: row.default_unit,
    useCount: row.use_count,
    lastUsedAt: row.last_used_at,
    updatedAt: row.updated_at,
  }))

/**
 * A template row of one kind. The content is checked separately: a damaged
 * template must not hide the others.
 */
function templateRowSchemaFor<P>(
  read: (schemaVersion: number, payload: unknown) => TemplateReadResult<P>,
) {
  return z
    .object({
      id: z.uuid(),
      name: z.string(),
      description: z.string().nullable(),
      payload: z.unknown(),
      schema_version: z.number().int(),
      updated_at: isoTimestamp,
    })
    .transform((row): TemplateOf<P> => {
      const result = read(row.schema_version, row.payload)
      return {
        id: row.id,
        name: row.name,
        description: row.description,
        content: result.ok ? result.payload : null,
        updatedAt: row.updated_at,
      }
    })
}

export const templateRowSchema: z.ZodType<ListTemplate> =
  templateRowSchemaFor(readListTemplate)
export const eventTemplateRowSchema: z.ZodType<EventTemplate> =
  templateRowSchemaFor(readEventTemplate)
export const calendarTemplateRowSchema: z.ZodType<CalendarTemplate> =
  templateRowSchemaFor(readCalendarTemplate)
