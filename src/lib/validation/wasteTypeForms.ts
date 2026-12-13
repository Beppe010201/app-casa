// Validation of the waste type form. Same limits as the database CHECKs
// (supabase/migrations/20261213164757_waste.sql).

import { isSingleEmoji } from '@/lib/emoji/emoji.ts'
import { PALETTE } from '@/lib/palette.ts'
import { productKey } from '@/lib/shopping/suggestions.ts'
import { z } from '@/lib/zod.ts'

export const WASTE_TYPE_NAME_MAX_LENGTH = 40
export const WASTE_INSTRUCTIONS_MAX_LENGTH = 1000

/**
 * New or changed type of waste. `otherNames` are the other types of the
 * house: two with the same name would be confused, so the app refuses them.
 */
export function wasteTypeFormSchema(otherNames: readonly string[]) {
  const taken = new Set(otherNames.map(productKey))
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, { error: 'Inserisci il nome del tipo di rifiuto' })
      .max(WASTE_TYPE_NAME_MAX_LENGTH, {
        error: `Il nome può avere al massimo ${WASTE_TYPE_NAME_MAX_LENGTH} caratteri`,
      })
      .refine((name) => !taken.has(productKey(name)), {
        error: 'Esiste già un tipo di rifiuto con questo nome',
      }),
    icon: z.string().refine(isSingleEmoji, { error: "Scegli un'emoji" }),
    color: z
      .string()
      .refine((value) => PALETTE.some((color) => color.value === value), {
        error: 'Scegli un colore',
      }),
    instructions: z
      .string()
      .trim()
      .max(WASTE_INSTRUCTIONS_MAX_LENGTH, {
        error: `Le istruzioni possono avere al massimo ${WASTE_INSTRUCTIONS_MAX_LENGTH} caratteri`,
      })
      .transform((value) => (value === '' ? null : value)),
  })
}

export type WasteTypeFormInput = z.input<ReturnType<typeof wasteTypeFormSchema>>
