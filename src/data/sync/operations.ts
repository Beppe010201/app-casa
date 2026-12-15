// Changes that wait in the queue on the device (the "outbox"), until the
// server receives them. Only the changes allowed without a connection
// (docs/DECISIONI.md, "Lista spesa offline" and the calendars). One queue for
// the whole app, so the order is one and one loop sends. Each one carries everything
// needed to send it later, also after the app was closed.

import { z } from '@/lib/zod.ts'

const id = z.string().min(1)

const itemFieldsSchema = z.object({
  name: z.string(),
  quantity: z.number().nullable(),
  unit: z.string().nullable(),
  categoryId: id.nullable(),
  note: z.string().nullable(),
  /** Values of the list's custom fields (Fase 5; missing in older records). */
  customFields: z.record(z.string(), z.unknown()).optional(),
})

export const pendingOperationSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('item.add'),
    item: itemFieldsSchema.extend({
      id,
      householdId: id,
      listId: id,
    }),
    /** Only for the message if the list was deleted meanwhile. */
    listName: z.string(),
  }),
  z.object({
    kind: z.literal('item.update'),
    id,
    listId: id,
    /** Only the changed fields: changes to other fields are not overwritten. */
    changes: itemFieldsSchema.partial(),
  }),
  z.object({
    kind: z.literal('item.check'),
    id,
    listId: id,
    checked: z.boolean(),
  }),
  z.object({ kind: z.literal('item.remove'), id, listId: id }),
  z.object({
    kind: z.literal('item.removeChecked'),
    listId: id,
    /** The items the person saw checked ("Togli i presi"). */
    ids: z.array(id),
  }),
  z.object({
    kind: z.literal('list.create'),
    list: z.object({
      id,
      householdId: id,
      name: z.string(),
      kind: z.enum(['shopping', 'checklist', 'generic']),
      position: z.number().int(),
    }),
  }),
  z.object({
    kind: z.literal('list.update'),
    id,
    changes: z.object({ name: z.string(), archived: z.boolean() }).partial(),
  }),
  // Calendars: only "done" works without a connection (docs/DECISIONI.md)
  z.object({
    kind: z.literal('occurrence.done'),
    /** Id of the status row if it is new (chosen on the device). */
    id,
    householdId: id,
    eventId: id,
    /** Original day of the occurrence. */
    occurrenceKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    done: z.boolean(),
  }),
  // Projects: only checking an item works without a connection
  z.object({
    kind: z.literal('sectionItem.check'),
    id,
    checked: z.boolean(),
  }),
])

export type PendingOperation = z.infer<typeof pendingOperationSchema>

/** A change in the queue: the order is the order of seq. */
export interface QueuedOperation {
  seq: number
  operation: PendingOperation
  /** When it was made on the device (ISO, UTC). */
  queuedAt: string
  /** Failed sends so far. */
  attempts: number
}

export const queuedOperationSchema = z.object({
  seq: z.number().int(),
  operation: pendingOperationSchema,
  queuedAt: z.string().min(1),
  attempts: z.number().int().min(0),
}) satisfies z.ZodType<QueuedOperation>
