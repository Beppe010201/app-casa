import { describe, expect, it } from 'vitest'
import type {
  ListItem,
  Product,
  ShoppingCategory,
  ShoppingList,
} from '@/data/types.ts'
import {
  initialShoppingState,
  itemsOf,
  shoppingReducer,
  type ShoppingState,
} from './shoppingState.ts'

const T0 = '2026-12-08T10:00:00.000Z'
const T1 = '2026-12-08T10:00:05.000Z'
const LIST = '44444444-4444-4444-8444-444444444444'
const OTHER_LIST = '99999999-9999-4999-8999-999999999999'

const category: ShoppingCategory = {
  id: 'c1',
  name: 'Pane',
  icon: '🥖',
  color: '#d97706',
  position: 0,
  updatedAt: T0,
}

const list: ShoppingList = {
  id: LIST,
  name: 'Spesa',
  kind: 'shopping',
  templateId: null,
  archived: false,
  position: 0,
  createdAt: T0,
  updatedAt: T0,
}

const item = (id: string, over: Partial<ListItem> = {}): ListItem => ({
  id,
  listId: LIST,
  name: id,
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
  createdAt: T0,
  updatedAt: T0,
  ...over,
})

const product: Product = {
  id: 'p1',
  name: 'Latte',
  categoryId: null,
  defaultQuantity: 1,
  defaultUnit: 'l',
  useCount: 3,
  lastUsedAt: T0,
  updatedAt: T0,
}

function loadedState(): ShoppingState {
  let state = shoppingReducer(initialShoppingState, {
    type: 'loaded',
    categories: [category],
    lists: [list],
    products: [product],
    fields: [],
  })
  state = shoppingReducer(state, {
    type: 'itemsLoaded',
    listId: LIST,
    items: [item('latte')],
  })
  return state
}

describe('shoppingReducer', () => {
  it('starts empty and fills with the first reads', () => {
    expect(itemsOf(initialShoppingState, LIST)).toBeNull()
    const state = loadedState()
    expect(state.categories).toEqual([category])
    expect(state.lists).toEqual([list])
    expect(state.products).toEqual([product])
    expect(itemsOf(state, LIST)).toEqual([item('latte')])
    expect(itemsOf(state, OTHER_LIST)).toBeNull()
  })

  it('applies changes from another device', () => {
    let state = loadedState()
    state = shoppingReducer(state, {
      type: 'change',
      change: { table: 'items', kind: 'upsert', row: item('pane') },
    })
    state = shoppingReducer(state, {
      type: 'change',
      change: {
        table: 'lists',
        kind: 'upsert',
        row: { ...list, name: 'Spesa grande', updatedAt: T1 },
      },
    })
    state = shoppingReducer(state, {
      type: 'change',
      change: { table: 'categories', kind: 'delete', id: 'c1' },
    })
    expect(itemsOf(state, LIST)!.map((i) => i.id)).toEqual(['latte', 'pane'])
    expect(state.lists![0]!.name).toBe('Spesa grande')
    expect(state.categories).toEqual([])
  })

  it('keeps the catalog up to date (a product used again, one forgotten)', () => {
    let state = loadedState()
    state = shoppingReducer(state, {
      type: 'change',
      change: {
        table: 'products',
        kind: 'upsert',
        row: { ...product, useCount: 4, updatedAt: T1 },
      },
    })
    expect(state.products![0]!.useCount).toBe(4)
    state = shoppingReducer(state, {
      type: 'change',
      change: { table: 'products', kind: 'delete', id: 'p1' },
    })
    expect(state.products).toEqual([])
  })

  it('ignores items of a list that is not open', () => {
    const state = loadedState()
    const next = shoppingReducer(state, {
      type: 'change',
      change: {
        table: 'items',
        kind: 'upsert',
        row: item('altro', { listId: OTHER_LIST }),
      },
    })
    expect(itemsOf(next, LIST)).toEqual([item('latte')])
  })

  it('changes before the first read are ignored (the read brings them)', () => {
    const next = shoppingReducer(initialShoppingState, {
      type: 'change',
      change: { table: 'items', kind: 'upsert', row: item('pane') },
    })
    expect(next).toEqual(initialShoppingState)
  })

  it('a fresh read keeps a newer row already on screen', () => {
    let state = loadedState()
    const checked = item('latte', {
      checked: true,
      checkedAt: T1,
      updatedAt: T1,
    })
    state = shoppingReducer(state, {
      type: 'change',
      change: { table: 'items', kind: 'upsert', row: checked },
    })
    state = shoppingReducer(state, {
      type: 'itemsLoaded',
      listId: LIST,
      items: [item('latte')],
    })
    expect(itemsOf(state, LIST)).toEqual([checked])
  })

  it('opening another list replaces the items', () => {
    const state = shoppingReducer(loadedState(), {
      type: 'itemsLoaded',
      listId: OTHER_LIST,
      items: [item('sale', { listId: OTHER_LIST })],
    })
    expect(itemsOf(state, LIST)).toBeNull()
    expect(itemsOf(state, OTHER_LIST)!.map((i) => i.id)).toEqual(['sale'])
  })

  it('records load errors and realtime status; a good read clears the error', () => {
    let state = shoppingReducer(initialShoppingState, {
      type: 'loadFailed',
      message: 'Connessione assente',
    })
    state = shoppingReducer(state, { type: 'realtime', status: 'offline' })
    expect(state.loadError).toBe('Connessione assente')
    expect(state.realtime).toBe('offline')
    state = shoppingReducer(state, {
      type: 'loaded',
      categories: [],
      lists: [],
      products: [],
      fields: [],
    })
    expect(state.loadError).toBeNull()
  })
})
