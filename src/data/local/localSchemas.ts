// Zod schemas for what the local copy gives back. The local copy is written
// by the app itself, but by any version of it (or damaged by the browser):
// what is read back is checked like any other incoming data, and a record
// that does not match makes the whole part count as "not saved yet".

import { FIELD_TYPES, fieldOptionsSchema } from '@/lib/fields/fields.ts'
import { isLocalDate } from '@/lib/recurrence/localDate.ts'
import { SECTION_TYPES } from '@/lib/projects/sections.ts'
import { listTemplatePayloadSchema } from '@/lib/templates/listTemplate.ts'
import { z } from '@/lib/zod.ts'
import type {
  Calendar,
  CalendarEvent,
  EventException,
  Expense,
  ExpenseBudget,
  ExpenseCategory,
  FieldDefinition,
  HouseholdWithMembers,
  ListItem,
  OccurrenceStatus,
  ProjectSection,
  SectionItem,
  Timing,
  ListTemplate,
  Product,
  Profile,
  ShoppingCategory,
  ShoppingList,
  WasteType,
} from '../types.ts'

const id = z.string().min(1)
const timestamp = z.string().min(1)
/** Custom field values; missing in copies saved before Fase 5: none. */
const customFields = z.record(z.string(), z.unknown()).default({})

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
  customFields,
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

export const localCalendarSchema = z.object({
  id,
  name: z.string(),
  icon: z.string(),
  color: z.string(),
  position: z.number().int(),
  visibility: z.enum(['shared', 'private']),
  // Missing in copies saved before the Differenziata: a standard calendar
  kind: z.enum(['standard', 'waste']).default('standard'),
  ownerId: id.nullable(),
  trackDone: z.boolean(),
  // Missing in copies saved before Fase 5: no template
  templateId: id.nullable().default(null),
  updatedAt: timestamp,
}) satisfies z.ZodType<Calendar>

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const timingSchema = z.discriminatedUnion('allDay', [
  z.object({
    allDay: z.literal(true),
    startDate: localDate,
    endDate: localDate,
  }),
  z.object({
    allDay: z.literal(false),
    startAt: timestamp,
    endAt: timestamp,
    timezone: z.string().min(1),
  }),
]) satisfies z.ZodType<Timing>

export const localEventSchema = z.object({
  id,
  calendarId: id.nullable(),
  title: z.string(),
  description: z.string().nullable(),
  // Missing in copies saved before the event color: same as no color
  color: z.string().nullable().default(null),
  timing: timingSchema,
  rrule: z.string().nullable(),
  // Missing in copies saved before the Differenziata: none
  rdates: z.array(localDate).nullable().default(null),
  wasteTypeId: id.nullable().default(null),
  // Missing in copies saved before Fase 5: an ordinary event
  isProject: z.boolean().default(false),
  customFields,
  templateId: id.nullable().default(null),
  createdAt: timestamp,
  updatedAt: timestamp,
}) satisfies z.ZodType<CalendarEvent>

export const localExceptionSchema = z.discriminatedUnion('action', [
  z.object({
    id,
    eventId: id,
    occurrenceKey: localDate,
    action: z.literal('cancelled'),
    updatedAt: timestamp,
  }),
  z.object({
    id,
    eventId: id,
    occurrenceKey: localDate,
    action: z.literal('moved'),
    timing: timingSchema,
    updatedAt: timestamp,
  }),
]) satisfies z.ZodType<EventException>

export const localStatusSchema = z.object({
  id,
  eventId: id,
  occurrenceKey: localDate,
  done: z.boolean(),
  doneBy: id.nullable(),
  doneAt: timestamp.nullable(),
  updatedAt: timestamp,
}) satisfies z.ZodType<OccurrenceStatus>

export const localWasteTypeSchema = z.object({
  id,
  name: z.string(),
  icon: z.string(),
  color: z.string(),
  instructions: z.string().nullable(),
  position: z.number().int(),
  updatedAt: timestamp,
}) satisfies z.ZodType<WasteType>

export const localFieldSchema = z.object({
  id,
  calendarId: id.nullable(),
  listId: id.nullable(),
  key: z.string().min(1),
  label: z.string(),
  type: z.enum(FIELD_TYPES),
  options: fieldOptionsSchema,
  required: z.boolean(),
  position: z.number().int(),
  updatedAt: timestamp,
}) satisfies z.ZodType<FieldDefinition>

export const localSectionSchema = z.object({
  id,
  eventId: id,
  title: z.string(),
  type: z.enum(SECTION_TYPES),
  body: z.string().nullable(),
  position: z.number().int(),
  updatedAt: timestamp,
}) satisfies z.ZodType<ProjectSection>

export const localSectionItemSchema = z.object({
  id,
  sectionId: id,
  text: z.string(),
  quantity: z.number().nullable(),
  unit: z.string().nullable(),
  checked: z.boolean(),
  checkedBy: id.nullable(),
  checkedAt: timestamp.nullable(),
  position: z.number().int(),
  createdAt: timestamp,
  updatedAt: timestamp,
}) satisfies z.ZodType<SectionItem>

/** Calendars hidden by the filter, as last read from the account. */
export const localHiddenSchema = z.array(id)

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
export const localExpenseCategorySchema = z.object({
  id,
  name: z.string(),
  icon: z.string(),
  color: z.string(),
  position: z.number().int(),
  updatedAt: timestamp,
}) satisfies z.ZodType<ExpenseCategory>

export const localExpenseSchema = z.object({
  id,
  spentOn: z.string().refine(isLocalDate),
  amountCents: z.number().int(),
  categoryId: id.nullable(),
  paidBy: id.nullable(),
  note: z.string().nullable(),
  createdBy: id.nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
}) satisfies z.ZodType<Expense>

export const localExpenseBudgetSchema = z.object({
  id,
  categoryId: id,
  validFrom: z.string().refine(isLocalDate),
  amountCents: z.number().int().nullable(),
  updatedAt: timestamp,
}) satisfies z.ZodType<ExpenseBudget>

export function parseAll<T>(schema: z.ZodType<T>, rows: unknown[]): T[] | null {
  const result = z.array(schema).safeParse(rows)
  return result.success ? result.data : null
}
