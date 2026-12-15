// Validation of the forms of a project's sections and their items. Same
// limits as the database (migration templates_fields_projects).

import {
  SECTION_BODY_MAX_LENGTH,
  SECTION_ITEM_MAX_LENGTH,
  SECTION_TITLE_MAX_LENGTH,
} from '@/lib/projects/sections.ts'
import { z } from '@/lib/zod.ts'
import { itemFormSchema } from './shoppingForms.ts'

export const sectionTitleSchema = z
  .string()
  .trim()
  .min(1, { error: 'Inserisci il titolo della sezione' })
  .max(SECTION_TITLE_MAX_LENGTH, {
    error: `Il titolo può avere al massimo ${SECTION_TITLE_MAX_LENGTH} caratteri`,
  })

/** The text of a "Testo" section; empty = nothing written (null). */
export const sectionBodySchema = z
  .string()
  .trim()
  .max(SECTION_BODY_MAX_LENGTH, {
    error: `Al massimo ${SECTION_BODY_MAX_LENGTH} caratteri`,
  })
  .transform((value) => (value === '' ? null : value))

/** An item of a section: text, and (lists) quantity and unit as typed. */
export const sectionItemFormSchema = itemFormSchema
  .pick({ quantity: true, unit: true })
  .extend({
    text: z
      .string()
      .trim()
      .min(1, { error: 'Scrivi la voce' })
      .max(SECTION_ITEM_MAX_LENGTH, {
        error: `Al massimo ${SECTION_ITEM_MAX_LENGTH} caratteri`,
      }),
  })

export type SectionItemFormInput = z.input<typeof sectionItemFormSchema>
