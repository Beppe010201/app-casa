// What the screen shows: the server data with the changes still in the queue
// applied on top, in order. Pure functions (same input, same output): the
// queue is the "setpoint", the server data the "actual value", and the screen
// shows the setpoint until the server confirms it.

import type {
  ListItem,
  OccurrenceStatus,
  SectionItem,
  ShoppingList,
} from '../types.ts'
import type { QueuedOperation } from './operations.ts'

/** Items of one list as they will be once the queue is sent. */
export function itemsWithPending(
  rows: readonly ListItem[],
  queue: readonly QueuedOperation[],
  listId: string,
  userId: string,
): ListItem[] {
  let items = [...rows]
  const replace = (id: string, change: (item: ListItem) => ListItem) => {
    items = items.map((item) => (item.id === id ? change(item) : item))
  }

  for (const { operation, queuedAt } of queue) {
    switch (operation.kind) {
      case 'item.add': {
        const { item } = operation
        if (item.listId !== listId || items.some((row) => row.id === item.id)) {
          break
        }
        items.push({
          id: item.id,
          listId: item.listId,
          name: item.name,
          quantity: item.quantity,
          unit: item.unit,
          categoryId: item.categoryId,
          productId: null,
          note: item.note,
          checked: false,
          checkedBy: null,
          checkedAt: null,
          position: 0,
          customFields: item.customFields ?? {},
          createdAt: queuedAt,
          updatedAt: queuedAt,
        })
        break
      }
      case 'item.update':
        // An item deleted meanwhile stays deleted (deletion wins)
        replace(operation.id, (item) => ({ ...item, ...operation.changes }))
        break
      case 'item.check':
        replace(operation.id, (item) =>
          item.checked === operation.checked
            ? item
            : {
                ...item,
                checked: operation.checked,
                checkedBy: operation.checked ? userId : null,
                // The real time is written by the server when it arrives
                checkedAt: operation.checked ? queuedAt : null,
              },
        )
        break
      case 'item.remove':
        items = items.filter((item) => item.id !== operation.id)
        break
      case 'item.removeChecked': {
        if (operation.listId !== listId) break
        // Like the server: only the ones seen checked and still checked
        const seen = new Set(operation.ids)
        items = items.filter((item) => !(seen.has(item.id) && item.checked))
        break
      }
      case 'list.create':
      case 'list.update':
      case 'occurrence.done':
      case 'sectionItem.check':
        break
    }
  }
  return items
}

/** Items of the project sections as they will be once the queue is sent. */
export function sectionItemsWithPending(
  rows: readonly SectionItem[],
  queue: readonly QueuedOperation[],
  userId: string,
): SectionItem[] {
  let items = [...rows]
  for (const { operation, queuedAt } of queue) {
    if (operation.kind !== 'sectionItem.check') continue
    // An item deleted meanwhile stays deleted
    items = items.map((item) =>
      item.id !== operation.id || item.checked === operation.checked
        ? item
        : {
            ...item,
            checked: operation.checked,
            checkedBy: operation.checked ? userId : null,
            // The real time is written by the server when it arrives
            checkedAt: operation.checked ? queuedAt : null,
          },
    )
  }
  return items
}

/**
 * "Done" of the occurrences as it will be once the queue is sent. A row not
 * yet on the server gets the id chosen on the device.
 */
export function statusesWithPending(
  rows: readonly OccurrenceStatus[],
  queue: readonly QueuedOperation[],
  userId: string,
): OccurrenceStatus[] {
  let statuses = [...rows]
  for (const { operation, queuedAt } of queue) {
    if (operation.kind !== 'occurrence.done') continue
    const shown = {
      done: operation.done,
      doneBy: operation.done ? userId : null,
      // The real time is written by the server when it arrives
      doneAt: operation.done ? queuedAt : null,
    }
    const same = (status: OccurrenceStatus) =>
      status.eventId === operation.eventId &&
      status.occurrenceKey === operation.occurrenceKey
    if (statuses.some(same)) {
      statuses = statuses.map((status) =>
        same(status) && status.done !== operation.done
          ? { ...status, ...shown }
          : status,
      )
    } else {
      statuses.push({
        id: operation.id,
        eventId: operation.eventId,
        occurrenceKey: operation.occurrenceKey,
        ...shown,
        updatedAt: queuedAt,
      })
    }
  }
  return statuses
}

/** Lists as they will be once the queue is sent. */
export function listsWithPending(
  rows: readonly ShoppingList[],
  queue: readonly QueuedOperation[],
): ShoppingList[] {
  let lists = [...rows]
  for (const { operation, queuedAt } of queue) {
    if (operation.kind === 'list.create') {
      const { list } = operation
      if (lists.some((row) => row.id === list.id)) continue
      lists.push({
        id: list.id,
        name: list.name,
        kind: list.kind,
        templateId: null,
        archived: false,
        position: list.position,
        createdAt: queuedAt,
        updatedAt: queuedAt,
      })
    } else if (operation.kind === 'list.update') {
      lists = lists.map((list) =>
        list.id === operation.id ? { ...list, ...operation.changes } : list,
      )
    }
  }
  return lists
}
