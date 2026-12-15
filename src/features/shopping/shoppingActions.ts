// Changes to lists and items that also work without a connection: each one
// goes into the queue on the device (src/data/sync/), is shown at once and
// reaches the server when it can (docs/DECISIONI.md, "Lista spesa offline").

import type { ItemFields } from '@/data/listItemsRepo.ts'
import type { ListChanges } from '@/data/listsRepo.ts'
import type { PendingOperation } from '@/data/sync/operations.ts'
import type { ListItem, ShoppingList } from '@/data/types.ts'
import { sameValues } from '@/lib/fields/fields.ts'
import { newId } from '@/lib/ids.ts'

export interface ShoppingActions {
  addItem: (list: ShoppingList, fields: ItemFields) => Promise<void>
  /** Sends only the fields that changed (the others are not overwritten). */
  updateItem: (item: ListItem, fields: ItemFields) => Promise<void>
  setChecked: (item: ListItem, checked: boolean) => Promise<void>
  removeItem: (item: ListItem) => Promise<void>
  /** "Togli i presi": the items seen checked. */
  removeChecked: (listId: string, ids: readonly string[]) => Promise<void>
  /** Returns the id of the new list (chosen here, so it can be opened at once). */
  createList: (name: string) => Promise<string>
  updateList: (list: ShoppingList, changes: ListChanges) => Promise<void>
}

const FIELDS = ['name', 'quantity', 'unit', 'categoryId', 'note'] as const

/** Only the fields whose value is different. */
export function changedFields(
  item: ListItem,
  fields: ItemFields,
): Partial<ItemFields> {
  const changes: Partial<ItemFields> = {}
  for (const field of FIELDS) {
    if (fields[field] !== item[field]) {
      Object.assign(changes, { [field]: fields[field] })
    }
  }
  // Custom fields: the whole set, when given and different
  if (
    fields.customFields !== undefined &&
    !sameValues(fields.customFields, item.customFields)
  ) {
    changes.customFields = fields.customFields
  }
  return changes
}

export function createShoppingActions(
  householdId: string,
  enqueue: (operation: PendingOperation) => Promise<void>,
): ShoppingActions {
  return {
    addItem: (list, fields) =>
      enqueue({
        kind: 'item.add',
        item: { ...fields, id: newId(), householdId, listId: list.id },
        listName: list.name,
      }),

    async updateItem(item, fields) {
      const changes = changedFields(item, fields)
      if (Object.keys(changes).length === 0) return
      await enqueue({
        kind: 'item.update',
        id: item.id,
        listId: item.listId,
        changes,
      })
    },

    setChecked: (item, checked) =>
      enqueue({
        kind: 'item.check',
        id: item.id,
        listId: item.listId,
        checked,
      }),

    removeItem: (item) =>
      enqueue({ kind: 'item.remove', id: item.id, listId: item.listId }),

    async removeChecked(listId, ids) {
      if (ids.length === 0) return
      await enqueue({ kind: 'item.removeChecked', listId, ids: [...ids] })
    },

    async createList(name) {
      const id = newId()
      await enqueue({
        kind: 'list.create',
        list: { id, householdId, name, kind: 'shopping', position: 0 },
      })
      return id
    },

    async updateList(list, changes) {
      await enqueue({ kind: 'list.update', id: list.id, changes })
    },
  }
}
