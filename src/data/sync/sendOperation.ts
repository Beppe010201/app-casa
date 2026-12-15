// Sends one queued change to the server with the normal repositories (same
// permissions and RLS as online use), and decides what to do with the answer:
// done, discarded (it can never succeed) or retry later.

import type { CalendarChange } from '../calendarRealtime.ts'
import { DataError } from '../errors.ts'
import { eventsRepo } from '../eventsRepo.ts'
import { listItemsRepo, type ItemChanges } from '../listItemsRepo.ts'
import { listsRepo } from '../listsRepo.ts'
import { projectSectionsRepo } from '../projectSectionsRepo.ts'
import type { ShoppingChange } from '../shoppingRealtime.ts'
import type { PendingOperation } from './operations.ts'

/** The server's answer to a queued change, for the screen and the device. */
export type SyncedChange = ShoppingChange | CalendarChange

const CALENDAR_TABLES: ReadonlySet<string> = new Set<CalendarChange['table']>([
  'calendars',
  'events',
  'exceptions',
  'statuses',
  'wasteTypes',
  // Custom fields arrive from both sections; no queued change gives them back
  'fields',
  'sections',
  'sectionItems',
])

export function isCalendarChange(
  change: SyncedChange,
): change is CalendarChange {
  return CALENDAR_TABLES.has(change.table)
}

export function isShoppingChange(
  change: SyncedChange,
): change is ShoppingChange {
  return !isCalendarChange(change)
}

/**
 * - gone: the item, list or event was deleted meanwhile (deletion wins,
 *   silently);
 * - list_deleted: items added to a list deleted meanwhile (with a notice);
 * - refused: the server refused it (permissions, invalid data);
 * - failed: unexpected error, still there after several attempts.
 */
export type DiscardReason = 'gone' | 'list_deleted' | 'refused' | 'failed'

export type SendOutcome =
  | { kind: 'done'; change: SyncedChange | null }
  | { kind: 'discard'; reason: DiscardReason }
  | { kind: 'retry' }

/** Unexpected errors are retried this many times, then discarded. */
export const MAX_UNKNOWN_ATTEMPTS = 5

const itemChange = (row: Awaited<ReturnType<typeof listItemsRepo.add>>) =>
  ({ table: 'items', kind: 'upsert', row }) as const

/** Without the category: the way the database treats a deleted category. */
function withoutCategory(changes: ItemChanges): ItemChanges {
  const { categoryId: _removed, ...rest } = changes
  return rest
}

async function addItem(
  operation: Extract<PendingOperation, { kind: 'item.add' }>,
): Promise<ShoppingChange | null> {
  try {
    return itemChange(await listItemsRepo.add(operation.item))
  } catch (error) {
    // Sent before, the answer was lost: it is already there
    if (isCode(error, 'already_exists')) return null
    // The list or the category was deleted: try once in "Senza categoria"
    if (isCode(error, 'not_found') && operation.item.categoryId !== null) {
      return addItem({
        ...operation,
        item: { ...operation.item, categoryId: null },
      })
    }
    throw error
  }
}

async function updateItem(
  id: string,
  changes: ItemChanges,
): Promise<ShoppingChange | null> {
  if (Object.keys(changes).length === 0) return null
  try {
    return itemChange(await listItemsRepo.update(id, changes))
  } catch (error) {
    if (isCode(error, 'not_found') && changes.categoryId !== undefined) {
      return updateItem(id, withoutCategory(changes))
    }
    throw error
  }
}

async function send(operation: PendingOperation): Promise<SyncedChange | null> {
  switch (operation.kind) {
    case 'item.add':
      return addItem(operation)
    case 'item.update':
      return updateItem(operation.id, operation.changes)
    case 'item.check':
      return itemChange(
        await listItemsRepo.setChecked(operation.id, operation.checked),
      )
    case 'item.remove':
      await listItemsRepo.remove(operation.id)
      return { table: 'items', kind: 'delete', id: operation.id }
    case 'item.removeChecked':
      // The server answer does not say which ones: realtime and reads tell
      await listItemsRepo.removeChecked(operation.listId, operation.ids)
      return null
    case 'list.create':
      try {
        const row = await listsRepo.create(operation.list)
        return { table: 'lists', kind: 'upsert', row }
      } catch (error) {
        if (isCode(error, 'already_exists')) return null
        throw error
      }
    case 'list.update': {
      const row = await listsRepo.update(operation.id, operation.changes)
      return { table: 'lists', kind: 'upsert', row }
    }
    case 'occurrence.done': {
      // Sent twice is harmless: the second one finds the row and updates it
      const row = await eventsRepo.setDone({
        id: operation.id,
        householdId: operation.householdId,
        eventId: operation.eventId,
        occurrenceKey: operation.occurrenceKey,
        done: operation.done,
      })
      return { table: 'statuses', kind: 'upsert', row }
    }
    case 'sectionItem.check': {
      const row = await projectSectionsRepo.setItemChecked(
        operation.id,
        operation.checked,
      )
      return { table: 'sectionItems', kind: 'upsert', row }
    }
  }
}

function isCode(error: unknown, code: DataError['code']): boolean {
  return error instanceof DataError && error.code === code
}

/** What to do after an error (attempts: failed sends before this one). */
export function classifyError(
  operation: PendingOperation,
  error: unknown,
  attempts: number,
): SendOutcome {
  const code = error instanceof DataError ? error.code : 'unknown'
  switch (code) {
    // Wait: connection, a session to renew, too many requests
    case 'network':
    case 'not_signed_in':
    case 'rate_limited':
      return { kind: 'retry' }
    case 'not_found':
      return {
        kind: 'discard',
        reason: operation.kind === 'item.add' ? 'list_deleted' : 'gone',
      }
    case 'not_allowed':
      // An event deleted (or made personal by the other person) meanwhile:
      // the database refuses the row before checking the event exists
      if (
        operation.kind === 'occurrence.done' ||
        operation.kind === 'sectionItem.check'
      ) {
        return { kind: 'discard', reason: 'gone' }
      }
      return { kind: 'discard', reason: 'refused' }
    case 'invalid_request':
    case 'already_exists':
      return { kind: 'discard', reason: 'refused' }
    default:
      return attempts + 1 >= MAX_UNKNOWN_ATTEMPTS
        ? { kind: 'discard', reason: 'failed' }
        : { kind: 'retry' }
  }
}

export async function sendOperation(
  operation: PendingOperation,
  attempts: number,
): Promise<SendOutcome> {
  try {
    return { kind: 'done', change: await send(operation) }
  } catch (error) {
    return classifyError(operation, error, attempts)
  }
}
