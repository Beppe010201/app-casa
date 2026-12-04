// Zod schemas for every row coming from the backend, and their conversion into
// the app's own types. Anything unexpected becomes DataError('unknown') instead
// of wrong data on screen.

import { z } from '@/lib/zod.ts'
import { DataError } from './errors.ts'
import type {
  AuthUser,
  Household,
  NewInvite,
  OpenInvite,
  Profile,
  Role,
} from './types.ts'

/** Parses backend data; never puts the data itself into the error. */
export function parseRow<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data)
  if (!result.success) throw new DataError('unknown')
  return result.data
}

const timestamp = z
  .string()
  .transform((value) => new Date(value))
  .refine((date) => !Number.isNaN(date.getTime()))

export const authUserSchema = z
  .object({ id: z.uuid(), email: z.string().min(1) })
  .transform((user): AuthUser => ({ id: user.id, email: user.email }))

export const profileRowSchema = z
  .object({
    user_id: z.uuid(),
    display_name: z.string().nullable(),
    timezone: z.string(),
  })
  .transform((row): Profile => ({
    userId: row.user_id,
    displayName: row.display_name,
    timezone: row.timezone,
  }))

export const householdRowSchema = z
  .object({ id: z.uuid(), name: z.string() })
  .transform((row): Household => ({ id: row.id, name: row.name }))

export const roleSchema = z.enum(['owner', 'member']) satisfies z.ZodType<Role>

export const membershipRowSchema = z
  .object({ household_id: z.uuid(), user_id: z.uuid(), role: roleSchema })
  .transform((row) => ({
    householdId: row.household_id,
    userId: row.user_id,
    role: row.role,
  }))

export const memberNameRowSchema = z
  .object({ user_id: z.uuid(), display_name: z.string().nullable() })
  .transform((row) => ({ userId: row.user_id, displayName: row.display_name }))

export const openInviteRowSchema = z
  .object({ id: z.uuid(), expires_at: timestamp })
  .transform((row): OpenInvite => ({ id: row.id, expiresAt: row.expires_at }))

/** create_invite() returns exactly one row. */
export const newInviteRowsSchema = z
  .array(
    z.object({
      invite_id: z.uuid(),
      invite_code: z.string().regex(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/),
      invite_expires_at: timestamp,
    }),
  )
  .length(1)
  .transform(([row]): NewInvite => ({
    id: row!.invite_id,
    code: row!.invite_code,
    expiresAt: row!.invite_expires_at,
  }))

/** Error body of the redeem-invite Edge Function. */
export const redeemErrorBodySchema = z.object({
  ok: z.literal(false),
  error: z.string(),
})
