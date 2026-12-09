// Zod schemas for what the local copy gives back. The local copy is written
// by the app itself, but by any version of it (or damaged by the browser):
// what is read back is checked like any other incoming data, and a record
// that does not match makes the whole part count as "not saved yet".

import { listTemplatePayloadSchema } from '@/lib/shopping/templatePayload.ts'
import { z } from '@/lib/zod.ts'
import type {
  HouseholdWithMembers,
  ListItem,
  ListTemplate,
  Product,
  Profile,
  ShoppingCategory,
  ShoppingList,
} from '../types.ts'

const id = z.string().min(1)
const timestamp = z.string().min(1)

export const localCategorySchema = z.object({
  id,
  name: z.string(),
  icon: z.string(),
  color: z.string(),
  position: z.number().int(),
  updatedAt: timestamp,
}) satisfies z.ZodType<ShoppingCategory>

export const localListSchema = z.object({
  id,
  name: z.string(),
  kind: z.enum(['shopping', 'checklist', 'generic']),
  templateId: id.nullable(),
  archived: z.boolean(),
  position: z.number().int(),
  createdAt: timestamp,
  updatedAt: timestamp,
}) satisfies z.ZodType<ShoppingList>

export const localItemSchema = z.object({
  id,
  listId: id,
  name: z.string(),
  quantity: z.number().nullable(),
  unit: z.string().nullable(),
  categoryId: id.nullable(),
  productId: id.nullable(),
  note: z.string().nullable(),
  checked: z.boolean(),
  checkedBy: id.nullable(),
  checkedAt: timestamp.nullable(),
  position: z.number().int(),
  createdAt: timestamp,
  updatedAt: timestamp,
}) satisfies z.ZodType<ListItem>

export const localProductSchema = z.object({
  id,
  name: z.string(),
  categoryId: id.nullable(),
  defaultQuantity: z.number().nullable(),
  defaultUnit: z.string().nullable(),
  useCount: z.number().int(),
  lastUsedAt: timestamp.nullable(),
  updatedAt: timestamp,
}) satisfies z.ZodType<Product>

export const localTemplateSchema = z.object({
  id,
  name: z.string(),
  description: z.string().nullable(),
  content: listTemplatePayloadSchema.nullable(),
  updatedAt: timestamp,
}) satisfies z.ZodType<ListTemplate>

const profileSchema = z.object({
  userId: id,
  displayName: z.string().nullable(),
  timezone: z.string().min(1),
}) satisfies z.ZodType<Profile>

const householdSchema = z.object({
  household: z.object({ id, name: z.string() }),
  members: z.array(
    z.object({
      userId: id,
      role: z.enum(['owner', 'member']),
      displayName: z.string().nullable(),
    }),
  ),
}) satisfies z.ZodType<HouseholdWithMembers>

export const localSessionSchema = z.object({
  profile: profileSchema,
  household: householdSchema.nullable(),
})

/** The rows if every one matches the schema, otherwise null. */
export function parseAll<T>(schema: z.ZodType<T>, rows: unknown[]): T[] | null {
  const result = z.array(schema).safeParse(rows)
  return result.success ? result.data : null
}
