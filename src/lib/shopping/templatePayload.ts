// Content of a list template (templates.payload, target_type 'list').
// Versioned: schema_version 1. Checked when saved and when read back, because
// the database stores it as free JSON.

import { z } from '../zod.ts'
import { productKey } from './suggestions.ts'
import { QUANTITY_MAX, UNIT_MAX_LENGTH } from './quantity.ts'

export const LIST_TEMPLATE_SCHEMA_VERSION = 1
export const LIST_TEMPLATE_MAX_ITEMS = 300

const templateItemSchema = z.object({
  name: z.string().trim().min(1).max(100),
  quantity: z.number().positive().max(QUANTITY_MAX).nullable(),
  unit: z.string().trim().min(1).max(UNIT_MAX_LENGTH).nullable(),
  categoryId: z.uuid().nullable(),
  // Kept too: if the category is deleted and created again, it is found by name
  categoryName: z.string().trim().min(1).max(40).nullable(),
  note: z.string().trim().min(1).max(500).nullable(),
})

export const listTemplatePayloadSchema = z.object({
  items: z.array(templateItemSchema).max(LIST_TEMPLATE_MAX_ITEMS),
})

export type ListTemplateItem = z.infer<typeof templateItemSchema>
export type ListTemplatePayload = z.infer<typeof listTemplatePayloadSchema>

export type TemplateReadResult =
  | { ok: true; payload: ListTemplatePayload }
  | { ok: false; error: 'unsupported_version' | 'invalid_content' }

/** Reads a stored payload; never trusts it. */
export function readListTemplate(
  schemaVersion: number,
  payload: unknown,
): TemplateReadResult {
  if (schemaVersion !== LIST_TEMPLATE_SCHEMA_VERSION) {
    return { ok: false, error: 'unsupported_version' }
  }
  const parsed = listTemplatePayloadSchema.safeParse(payload)
  return parsed.success
    ? { ok: true, payload: parsed.data }
    : { ok: false, error: 'invalid_content' }
}

interface SourceItem {
  name: string
  quantity: number | null
  unit: string | null
  categoryId: string | null
  note: string | null
}

interface CategoryRef {
  id: string
  name: string
}

/**
 * "Salva come modello": all the items of the list (checked or not), without
 * their state. A product that appears twice is saved once.
 */
export function templateFromItems(
  items: readonly SourceItem[],
  categories: readonly CategoryRef[],
): ListTemplatePayload {
  const names = new Map(categories.map((c) => [c.id, c.name]))
  const seen = new Set<string>()
  const result: ListTemplateItem[] = []
  for (const item of items) {
    const key = productKey(item.name)
    if (seen.has(key)) continue
    seen.add(key)
    const categoryName = item.categoryId
      ? (names.get(item.categoryId) ?? null)
      : null
    result.push({
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      categoryId: categoryName ? item.categoryId : null,
      categoryName,
      note: item.note,
    })
  }
  return listTemplatePayloadSchema.parse({
    items: result.slice(0, LIST_TEMPLATE_MAX_ITEMS),
  })
}

export interface NewItemDraft {
  name: string
  quantity: number | null
  unit: string | null
  categoryId: string | null
  note: string | null
}

/**
 * "Nuova lista da modello": the items to create. The category is found by id,
 * or else by name (same name, any case); otherwise the item has no category.
 */
export function itemsFromTemplate(
  payload: ListTemplatePayload,
  categories: readonly CategoryRef[],
): NewItemDraft[] {
  const byId = new Set(categories.map((c) => c.id))
  const byName = new Map(categories.map((c) => [productKey(c.name), c.id]))
  return payload.items.map((item) => {
    let categoryId: string | null = null
    if (item.categoryId && byId.has(item.categoryId))
      categoryId = item.categoryId
    else if (item.categoryName)
      categoryId = byName.get(productKey(item.categoryName)) ?? null
    return {
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      categoryId,
      note: item.note,
    }
  })
}
