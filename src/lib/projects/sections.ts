// Sections of a project (project_sections) and their items (section_items).
// Same limits as the database (migration templates_fields_projects).
//
//   checklist: items with a box to check
//   list:      items with an optional quantity (e.g. things to buy)
//   text:      free text, no items

import { QUANTITY_MAX, UNIT_MAX_LENGTH } from '../shopping/quantity.ts'
import { z } from '../zod.ts'

export const SECTION_TYPES = ['checklist', 'list', 'text'] as const
export type SectionType = (typeof SECTION_TYPES)[number]

export const SECTION_TYPE_LABELS: Record<SectionType, string> = {
  checklist: 'Cose da fare (con spunta)',
  list: 'Elenco (con quantità)',
  text: 'Testo',
}

export const SECTION_TITLE_MAX_LENGTH = 60
export const SECTION_BODY_MAX_LENGTH = 5000
export const SECTION_ITEM_MAX_LENGTH = 200
/** Most sections of one project, and items of one section. */
export const MAX_SECTIONS = 20
export const MAX_SECTION_ITEMS = 200

export function hasItems(type: SectionType): boolean {
  return type !== 'text'
}

export const sectionItemDraftSchema = z.object({
  text: z.string().trim().min(1).max(SECTION_ITEM_MAX_LENGTH),
  quantity: z.number().positive().max(QUANTITY_MAX).nullable(),
  unit: z.string().trim().min(1).max(UNIT_MAX_LENGTH).nullable(),
})

/** A section with its items, without ids and checks (e.g. in a template). */
export const sectionDraftSchema = z
  .object({
    title: z.string().trim().min(1).max(SECTION_TITLE_MAX_LENGTH),
    type: z.enum(SECTION_TYPES),
    body: z.string().trim().min(1).max(SECTION_BODY_MAX_LENGTH).nullable(),
    items: z.array(sectionItemDraftSchema).max(MAX_SECTION_ITEMS),
  })
  .refine((section) => hasItems(section.type) || section.items.length === 0)
  .refine((section) => section.type === 'text' || section.body === null)

export type SectionItemDraft = z.infer<typeof sectionItemDraftSchema>
export type SectionDraft = z.infer<typeof sectionDraftSchema>

/** "3/8": checked items over all the items with a box. */
export function progressOf(
  sections: readonly { id: string; type: SectionType }[],
  items: readonly { sectionId: string; checked: boolean }[],
): { done: number; total: number } {
  const checklists = new Set(
    sections.filter((s) => s.type === 'checklist').map((s) => s.id),
  )
  let done = 0
  let total = 0
  for (const item of items) {
    if (!checklists.has(item.sectionId)) continue
    total += 1
    if (item.checked) done += 1
  }
  return { done, total }
}
