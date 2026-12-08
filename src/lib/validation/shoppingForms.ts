// Validation of the shopping list forms. Same limits as the database CHECKs
// (supabase/migrations/20261208194654_shopping_list.sql).

import {
  parseQuantity,
  UNIT_MAX_LENGTH,
  type QuantityResult,
} from '@/lib/shopping/quantity.ts'
import { z } from '@/lib/zod.ts'

export const LIST_NAME_MAX_LENGTH = 60
export const ITEM_NAME_MAX_LENGTH = 100
export const ITEM_NOTE_MAX_LENGTH = 500

const QUANTITY_MESSAGES: Record<
  Extract<QuantityResult, { ok: false }>['error'],
  string
> = {
  not_a_number: 'Scrivi un numero, per esempio 2 o 1,5',
  not_positive: 'La quantità deve essere maggiore di zero',
  too_large: 'Quantità troppo grande',
  too_precise: 'Al massimo 3 decimali',
}

/** Empty text → null (the database wants null, not ""). */
const emptyToNull = (value: string) => (value === '' ? null : value)

export const listNameSchema = z
  .string()
  .trim()
  .min(1, { error: 'Inserisci il nome della lista' })
  .max(LIST_NAME_MAX_LENGTH, {
    error: `Il nome può avere al massimo ${LIST_NAME_MAX_LENGTH} caratteri`,
  })

export const itemNameSchema = z
  .string()
  .trim()
  .min(1, { error: 'Scrivi cosa aggiungere' })
  .max(ITEM_NAME_MAX_LENGTH, {
    error: `Il nome può avere al massimo ${ITEM_NAME_MAX_LENGTH} caratteri`,
  })

export const itemFormSchema = z.object({
  name: itemNameSchema,
  quantity: z.string().transform((value, ctx) => {
    const result = parseQuantity(value)
    if (!result.ok) {
      ctx.addIssue({ code: 'custom', message: QUANTITY_MESSAGES[result.error] })
      return z.NEVER
    }
    return result.value
  }),
  unit: z
    .string()
    .trim()
    .max(UNIT_MAX_LENGTH, {
      error: `L'unità può avere al massimo ${UNIT_MAX_LENGTH} caratteri`,
    })
    .transform(emptyToNull),
  /** "" = Senza categoria. */
  categoryId: z.union([z.literal('').transform(() => null), z.uuid()]),
  note: z
    .string()
    .trim()
    .max(ITEM_NOTE_MAX_LENGTH, {
      error: `La nota può avere al massimo ${ITEM_NOTE_MAX_LENGTH} caratteri`,
    })
    .transform(emptyToNull),
})

/** What the item form holds: all text, as typed. */
export type ItemFormInput = z.input<typeof itemFormSchema>
export type ItemFormValues = z.output<typeof itemFormSchema>
