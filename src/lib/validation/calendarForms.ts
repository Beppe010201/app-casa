// Validation of the calendar forms. Same limits as the database CHECKs
// (supabase/migrations/20261210210703_calendars.sql).

import { isSingleEmoji } from '@/lib/emoji/emoji.ts'
import { PALETTE } from '@/lib/palette.ts'
import { productKey } from '@/lib/shopping/suggestions.ts'
import { z } from '@/lib/zod.ts'

export const CALENDAR_NAME_MAX_LENGTH = 40

/**
 * New or changed calendar. `otherNames` are the other calendars the person
 * sees: two with the same name would be confused in the filter, so the app
 * refuses them (the database does not need to).
 */
export function calendarFormSchema(otherNames: readonly string[]) {
  const taken = new Set(otherNames.map(productKey))
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, { error: 'Inserisci il nome del calendario' })
      .max(CALENDAR_NAME_MAX_LENGTH, {
        error: `Il nome può avere al massimo ${CALENDAR_NAME_MAX_LENGTH} caratteri`,
      })
      .refine((name) => !taken.has(productKey(name)), {
        error: 'Esiste già un calendario con questo nome',
      }),
    icon: z.string().refine(isSingleEmoji, { error: "Scegli un'emoji" }),
    color: z
      .string()
      .refine((value) => PALETTE.some((color) => color.value === value), {
        error: 'Scegli un colore',
      }),
    visibility: z.enum(['shared', 'private']),
    trackDone: z.boolean(),
  })
}

export type CalendarFormInput = z.input<ReturnType<typeof calendarFormSchema>>
