// Validation of the expense forms. Same limits as the database CHECKs
// (supabase/migrations/20261218120000_expenses.sql).

import { isSingleEmoji } from '@/lib/emoji/emoji.ts'
import { amountMessage, parseAmount } from '@/lib/expenses/money.ts'
import { PALETTE } from '@/lib/palette.ts'
import { isLocalDate } from '@/lib/recurrence/localDate.ts'
import { productKey } from '@/lib/shopping/suggestions.ts'
import { z } from '@/lib/zod.ts'

export const EXPENSE_CATEGORY_NAME_MAX_LENGTH = 40
export const EXPENSE_NOTE_MAX_LENGTH = 500

/** An amount typed by the user, into whole cents. */
const amountSchema = z.string().transform((text, ctx) => {
  const parsed = parseAmount(text)
  if (!parsed.ok) {
    ctx.addIssue({ code: 'custom', message: amountMessage(parsed.error) })
    return z.NEVER
  }
  return parsed.cents
})

/** An empty choice ("Senza categoria", "—") is null. */
const optionalId = z
  .union([z.literal(''), z.uuid()])
  .transform((value) => (value === '' ? null : value))

export const expenseFormSchema = z.object({
  spentOn: z
    .string()
    .refine(
      (value) =>
        isLocalDate(value) && value >= '2000-01-01' && value <= '2100-12-31',
      { error: 'Scegli il giorno della spesa' },
    ),
  amount: amountSchema,
  categoryId: optionalId,
  paidBy: optionalId,
  note: z
    .string()
    .trim()
    .max(EXPENSE_NOTE_MAX_LENGTH, {
      error: `La nota può avere al massimo ${EXPENSE_NOTE_MAX_LENGTH} caratteri`,
    })
    .transform((value) => (value === '' ? null : value)),
})

export type ExpenseFormInput = z.input<typeof expenseFormSchema>
export type ExpenseFormValues = z.output<typeof expenseFormSchema>

/**
 * New or changed category of the expenses, with its monthly budget (empty =
 * no budget). Two categories with the same name would be confused.
 */
export function expenseCategoryFormSchema(otherNames: readonly string[]) {
  const taken = new Set(otherNames.map(productKey))
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, { error: 'Inserisci il nome della categoria' })
      .max(EXPENSE_CATEGORY_NAME_MAX_LENGTH, {
        error: `Il nome può avere al massimo ${EXPENSE_CATEGORY_NAME_MAX_LENGTH} caratteri`,
      })
      .refine((name) => !taken.has(productKey(name)), {
        error: 'Esiste già una categoria con questo nome',
      }),
    icon: z.string().refine(isSingleEmoji, { error: "Scegli un'emoji" }),
    color: z
      .string()
      .refine((value) => PALETTE.some((color) => color.value === value), {
        error: 'Scegli un colore',
      }),
    budget: z.string().transform((text, ctx) => {
      if (text.trim() === '') return null
      const parsed = parseAmount(text)
      if (!parsed.ok) {
        ctx.addIssue({ code: 'custom', message: amountMessage(parsed.error) })
        return z.NEVER
      }
      return parsed.cents
    }),
  })
}

export type ExpenseCategoryFormInput = z.input<
  ReturnType<typeof expenseCategoryFormSchema>
>
