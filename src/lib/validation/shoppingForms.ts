// Validation of the shopping list forms. Same limits as the database CHECKs
// (supabase/migrations/20261208194654_shopping_list.sql).

import {
  parseQuantity,
  UNIT_MAX_LENGTH,
  type QuantityResult,
} from '@/lib/shopping/quantity.ts'
import { isSingleEmoji } from '@/lib/shopping/emoji.ts'
import { PALETTE } from '@/lib/shopping/palette.ts'
import { productKey } from '@/lib/shopping/suggestions.ts'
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

export const CATEGORY_NAME_MAX_LENGTH = 40

/**
 * New or changed category. `otherNames` are the names of the other categories:
 * the database refuses two with the same name (any case), the form says it first.
 */
export function categoryFormSchema(otherNames: readonly string[]) {
  const taken = new Set(otherNames.map((name) => name.trim().toLowerCase()))
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, { error: 'Inserisci il nome della categoria' })
      .max(CATEGORY_NAME_MAX_LENGTH, {
        error: `Il nome può avere al massimo ${CATEGORY_NAME_MAX_LENGTH} caratteri`,
      })
      .refine((name) => !taken.has(name.toLowerCase()), {
        error: 'Esiste già una categoria con questo nome',
      }),
    icon: z.string().refine(isSingleEmoji, { error: "Scegli un'emoji" }),
    color: z
      .string()
      .refine((value) => PALETTE.some((color) => color.value === value), {
        error: 'Scegli un colore',
      }),
  })
}

export type CategoryFormValues = z.output<ReturnType<typeof categoryFormSchema>>

/**
 * Changed catalog product (page "Prodotti frequenti"). `otherNames` are the
 * other products: the database refuses two with the same name (any case,
 * any spaces), the form says it first.
 */
export function productFormSchema(otherNames: readonly string[]) {
  const taken = new Set(otherNames.map(productKey))
  return itemFormSchema.omit({ note: true }).extend({
    name: z
      .string()
      .trim()
      .min(1, { error: 'Inserisci il nome del prodotto' })
      .max(ITEM_NAME_MAX_LENGTH, {
        error: `Il nome può avere al massimo ${ITEM_NAME_MAX_LENGTH} caratteri`,
      })
      .refine((name) => !taken.has(productKey(name)), {
        error: 'Esiste già un prodotto con questo nome',
      }),
  })
}

export type ProductFormInput = z.input<ReturnType<typeof productFormSchema>>

export const TEMPLATE_NAME_MAX_LENGTH = 60
export const TEMPLATE_DESCRIPTION_MAX_LENGTH = 200

/**
 * New or renamed template. `otherNames` are the other templates: two with the
 * same name (any case, any spaces) would be confused in the lists, so the app
 * refuses them (the database does not need to).
 */
export function templateFormSchema(otherNames: readonly string[]) {
  const taken = new Set(otherNames.map(productKey))
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, { error: 'Inserisci il nome del modello' })
      .max(TEMPLATE_NAME_MAX_LENGTH, {
        error: `Il nome può avere al massimo ${TEMPLATE_NAME_MAX_LENGTH} caratteri`,
      })
      .refine((name) => !taken.has(productKey(name)), {
        error: 'Esiste già un modello con questo nome',
      }),
    description: z
      .string()
      .trim()
      .max(TEMPLATE_DESCRIPTION_MAX_LENGTH, {
        error: `La descrizione può avere al massimo ${TEMPLATE_DESCRIPTION_MAX_LENGTH} caratteri`,
      })
      .transform(emptyToNull),
  })
}
