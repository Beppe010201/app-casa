// Validation of what people type in the forms. Messages are shown in the UI.
// Limits come from inviteRules (shared with the Edge Function) and match the
// database CHECK constraints.

import {
  DISPLAY_NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  isWellFormedInviteCode,
  normalizeInviteCode,
} from '@/lib/inviteRules.ts'
import { z } from '@/lib/zod.ts'

/** Same limit as the households.name CHECK. */
export const HOUSEHOLD_NAME_MAX_LENGTH = 60

const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, { error: "Inserisci l'email" })
  .max(EMAIL_MAX_LENGTH, { error: 'Email troppo lunga' })
  .pipe(z.email({ error: 'Email non valida' }))

const newPassword = z
  .string()
  .min(PASSWORD_MIN_LENGTH, {
    error: `La password deve avere almeno ${PASSWORD_MIN_LENGTH} caratteri`,
  })
  .max(PASSWORD_MAX_LENGTH, {
    error: `La password può avere al massimo ${PASSWORD_MAX_LENGTH} caratteri`,
  })

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, { error: 'Inserisci il nome' })
  .max(DISPLAY_NAME_MAX_LENGTH, {
    error: `Il nome può avere al massimo ${DISPLAY_NAME_MAX_LENGTH} caratteri`,
  })

export const householdNameSchema = z
  .string()
  .trim()
  .min(1, { error: 'Inserisci il nome della casa' })
  .max(HOUSEHOLD_NAME_MAX_LENGTH, {
    error: `Il nome può avere al massimo ${HOUSEHOLD_NAME_MAX_LENGTH} caratteri`,
  })

/** Sign-in checks only that something was typed: the length rules apply to new passwords. */
export const signInSchema = z.object({
  email,
  password: z.string().min(1, { error: 'Inserisci la password' }),
})

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, { error: 'Inserisci la password attuale' }),
    newPassword,
    confirmPassword: z.string(),
  })
  .refine((form) => form.confirmPassword === form.newPassword, {
    error: 'Le due password non coincidono',
    path: ['confirmPassword'],
  })
  .refine((form) => form.newPassword !== form.currentPassword, {
    error: 'La nuova password deve essere diversa da quella attuale',
    path: ['newPassword'],
  })

export const redeemInviteSchema = z
  .object({
    code: z
      .string()
      .transform(normalizeInviteCode)
      .refine(isWellFormedInviteCode, {
        error: 'Il codice ha 12 caratteri, per esempio ABCD-EFGH-JKLM',
      }),
    displayName: displayNameSchema,
    email,
    password: newPassword,
    confirmPassword: z.string(),
  })
  .refine((form) => form.confirmPassword === form.password, {
    error: 'Le due password non coincidono',
    path: ['confirmPassword'],
  })

export type SignInForm = z.infer<typeof signInSchema>
export type ChangePasswordForm = z.infer<typeof changePasswordSchema>
export type RedeemInviteForm = z.infer<typeof redeemInviteSchema>
