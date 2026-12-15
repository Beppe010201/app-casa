// State of the Shopping section, as a pure function (like a PLC step sequence:
// same input events, same result; easy to test without a screen).

import type { RealtimeStatus, ShoppingChange } from '@/data/shoppingRealtime.ts'
import type {
  FieldDefinition,
  ListItem,
  Product,
  ShoppingCategory,
  ShoppingList,
} from '@/data/types.ts'
import { applyRowChange, mergeSnapshot } from '@/lib/shopping/sync.ts'

export interface ShoppingState {
  /** null until the first read. */
  categories: ShoppingCategory[] | null
  lists: ShoppingList[] | null
  /** Catalog of products already used (suggestions). */
  products: Product[] | null
  /** All custom fields: those of the lists are used here. */
  fields: FieldDefinition[] | null
  /** Items of the open list only; null until read. */
  items: { listId: string; rows: ListItem[] } | null
  realtime: 'connecting' | RealtimeStatus
  loadError: string | null
}

export const initialShoppingState: ShoppingState = {
  categories: null,
  lists: null,
  products: null,
  fields: null,
  items: null,
  realtime: 'connecting',
  loadError: null,
}

export type ShoppingAction =
  | {
      type: 'loaded'
      categories: ShoppingCategory[]
      lists: ShoppingList[]
      products: Product[]
      fields: FieldDefinition[]
    }
  | { type: 'itemsLoaded'; listId: string; items: ListItem[] }
  | { type: 'loadFailed'; message: string }
  | { type: 'realtime'; status: RealtimeStatus }
  /** From another device, or the answer of our own save. */
  | { type: 'change'; change: ShoppingChange }

export function shoppingReducer(
  state: ShoppingState,
  action: ShoppingAction,
): ShoppingState {
  switch (action.type) {
    case 'loaded':
      return {
        ...state,
        categories: mergeSnapshot(state.categories, action.categories),
        lists: mergeSnapshot(state.lists, action.lists),
        products: mergeSnapshot(state.products, action.products),
        fields: mergeSnapshot(state.fields, action.fields),
        loadError: null,
      }
    case 'itemsLoaded': {
      const current =
        state.items?.listId === action.listId ? state.items.rows : null
      return {
        ...state,
        items: {
          listId: action.listId,
          rows: mergeSnapshot(current, action.items),
        },
        loadError: null,
      }
    }
    case 'loadFailed':
      return { ...state, loadError: action.message }
    case 'realtime':
      return { ...state, realtime: action.status }
    case 'change':
      return applyChange(state, action.change)
  }
}

function applyChange(
  state: ShoppingState,
  change: ShoppingChange,
): ShoppingState {
  switch (change.table) {
    case 'categories':
      return state.categories === null
        ? state
        : { ...state, categories: applyRowChange(state.categories, change) }
    case 'lists':
      return state.lists === null
        ? state
        : { ...state, lists: applyRowChange(state.lists, change) }
    case 'items': {
      const items = state.items
      if (items === null) return state
      // Items of other lists are not on screen
      if (change.kind === 'upsert' && change.row.listId !== items.listId) {
        return state
      }
      return {
        ...state,
        items: { ...items, rows: applyRowChange(items.rows, change) },
      }
    }
    case 'products':
      return state.products === null
        ? state
        : { ...state, products: applyRowChange(state.products, change) }
    case 'fields':
      return state.fields === null
        ? state
        : { ...state, fields: applyRowChange(state.fields, change) }
  }
}

/** Items of this list, or null while they are being read. */
export function itemsOf(
  state: ShoppingState,
  listId: string,
): ListItem[] | null {
  return state.items?.listId === listId ? state.items.rows : null
}
