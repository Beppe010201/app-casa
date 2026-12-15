// Sample data for the component tests of the Shopping section (no real data).

import { vi } from 'vitest'
import type { ListItem, ShoppingCategory, ShoppingList } from '@/data/types.ts'
import type { ShoppingActions } from '../shoppingActions.ts'

export const HOUSE = '33333333-3333-4333-8333-333333333333'
export const LIST_ID = '44444444-4444-4444-8444-444444444444'
export const T = '2026-12-09T10:00:00.000Z'

export const DAIRY_ID = '66666666-6666-4666-8666-666666666666'
export const BREAD_ID = '77777777-7777-4777-8777-777777777777'

export function category(
  id: string,
  name: string,
  position: number,
  icon = '🥛',
): ShoppingCategory {
  return { id, name, icon, color: '#2563eb', position, updatedAt: T }
}

export const DAIRY = category(DAIRY_ID, 'Latticini', 1, '🥛')
export const BREAD = category(BREAD_ID, 'Pane', 0, '🥖')

export function list(changes: Partial<ShoppingList> = {}): ShoppingList {
  return {
    id: LIST_ID,
    name: 'Spesa settimanale',
    kind: 'shopping',
    templateId: null,
    archived: false,
    position: 0,
    createdAt: T,
    updatedAt: T,
    ...changes,
  }
}

export function item(
  id: string,
  name: string,
  changes: Partial<ListItem> = {},
): ListItem {
  return {
    id,
    listId: LIST_ID,
    name,
    quantity: null,
    unit: null,
    categoryId: null,
    productId: null,
    note: null,
    checked: false,
    checkedBy: null,
    checkedAt: null,
    position: 0,
    customFields: {},
    createdAt: T,
    updatedAt: T,
    ...changes,
  }
}

/** Queue actions that only record the calls (and succeed). */
export function fakeActions() {
  const done = async () => undefined
  return {
    addItem: vi.fn<ShoppingActions['addItem']>(done),
    updateItem: vi.fn<ShoppingActions['updateItem']>(done),
    setChecked: vi.fn<ShoppingActions['setChecked']>(done),
    removeItem: vi.fn<ShoppingActions['removeItem']>(done),
    removeChecked: vi.fn<ShoppingActions['removeChecked']>(done),
    createList: vi.fn<ShoppingActions['createList']>(async () => NEW_LIST_ID),
    updateList: vi.fn<ShoppingActions['updateList']>(done),
  } satisfies ShoppingActions
}

export const NEW_LIST_ID = '55555555-5555-4555-8555-555555555555'
