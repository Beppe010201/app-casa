// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from '@/data/errors.ts'
import { localStore } from '@/data/local/localStore.ts'
import {
  BREAD,
  DAIRY,
  HOUSE,
  item,
  list,
  LIST_ID,
  T,
} from './testing/fixtures.ts'
import { useShopping } from './useShopping.ts'

const repos = vi.hoisted(() => ({
  categories: { listAll: vi.fn() },
  lists: { listAll: vi.fn(), create: vi.fn(), update: vi.fn() },
  products: { listAll: vi.fn() },
  fields: { listAll: vi.fn() },
  items: {
    listByList: vi.fn(),
    listByLists: vi.fn(),
    add: vi.fn(),
    update: vi.fn(),
    setChecked: vi.fn(),
    remove: vi.fn(),
    removeChecked: vi.fn(),
  },
}))
vi.mock('@/data/categoriesRepo.ts', () => ({
  categoriesRepo: repos.categories,
}))
vi.mock('@/data/listsRepo.ts', () => ({ listsRepo: repos.lists }))
vi.mock('@/data/productsRepo.ts', () => ({ productsRepo: repos.products }))
vi.mock('@/data/listItemsRepo.ts', () => ({ listItemsRepo: repos.items }))
vi.mock('@/data/fieldDefinitionsRepo.ts', () => ({
  fieldDefinitionsRepo: repos.fields,
}))
vi.mock('@/data/shoppingRealtime.ts', () => ({
  shoppingRealtime: { subscribe: () => () => undefined },
}))

const USER = '11111111-1111-4111-8111-111111111111'
const MILK = item('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Latte')
const BREAD_ITEM = item('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Pane')
const ARCHIVED = list({
  id: '55555555-5555-4555-8555-555555555555',
  name: 'Vecchia',
  archived: true,
})

/** The server answers as usual. */
function online() {
  repos.categories.listAll.mockResolvedValue([DAIRY, BREAD])
  repos.lists.listAll.mockResolvedValue([list(), ARCHIVED])
  repos.products.listAll.mockResolvedValue([])
  repos.fields.listAll.mockResolvedValue([])
  repos.items.listByList.mockResolvedValue([MILK, BREAD_ITEM])
  repos.items.listByLists.mockResolvedValue([MILK, BREAD_ITEM])
}

/** Every request fails for lack of connection. */
function offline() {
  for (const repo of Object.values(repos)) {
    for (const call of Object.values(repo)) {
      call.mockRejectedValue(new DataError('network'))
    }
  }
}

beforeEach(() => {
  vi.resetAllMocks()
})

afterEach(async () => {
  await localStore.remove(USER)
})

describe('useShopping', () => {
  it('online: shows the server data and keeps a copy on the device, items of every list in use too', async () => {
    online()
    const { result } = renderHook(() => useShopping(USER, HOUSE, LIST_ID))
    await waitFor(() =>
      expect(result.current.state.items?.rows).toEqual([MILK, BREAD_ITEM]),
    )
    expect(result.current.state.lists).toEqual([list(), ARCHIVED])
    // Archived lists are not kept on the device
    await waitFor(() =>
      expect(repos.items.listByLists).toHaveBeenCalledWith([LIST_ID]),
    )
    const local = localStore.forUser(USER)
    await waitFor(async () =>
      expect(await local.readItems(LIST_ID)).toEqual([MILK, BREAD_ITEM]),
    )
    expect((await local.readShopping())?.lists).toEqual([list(), ARCHIVED])
  })

  it('offline: opens from the copy on the device, without errors', async () => {
    const local = localStore.forUser(USER)
    await local.saveShopping({
      categories: [DAIRY],
      lists: [list()],
      products: [],
      fields: [],
    })
    await local.saveItems(LIST_ID, [MILK])
    offline()

    const { result } = renderHook(() => useShopping(USER, HOUSE, LIST_ID))
    await waitFor(() =>
      expect(result.current.state.items?.rows).toEqual([MILK]),
    )
    expect(result.current.state.lists).toEqual([list()])
    // Let the server reads fail: still no error on screen
    await waitFor(() => expect(repos.items.listByList).toHaveBeenCalled())
    await act(async () => undefined)
    expect(result.current.state.loadError).toBeNull()
  })

  it('offline without a copy: the error is shown', async () => {
    offline()
    const { result } = renderHook(() => useShopping(USER, HOUSE, null))
    await waitFor(() =>
      expect(result.current.state.loadError).toMatch(/Connessione assente/),
    )
  })

  it('offline: a check is shown at once and waits in the queue', async () => {
    const local = localStore.forUser(USER)
    await local.saveShopping({
      categories: [],
      lists: [list()],
      products: [],
      fields: [],
    })
    await local.saveItems(LIST_ID, [MILK])
    offline()

    const { result } = renderHook(() => useShopping(USER, HOUSE, LIST_ID))
    await waitFor(() =>
      expect(result.current.state.items?.rows).toEqual([MILK]),
    )
    await act(() => result.current.actions.setChecked(MILK, true))

    expect(result.current.state.items?.rows[0]).toMatchObject({
      id: MILK.id,
      checked: true,
      checkedBy: USER,
    })
    expect(result.current.sync.pending).toHaveLength(1)
    expect((await local.readQueue()).queue).toHaveLength(1)
  })

  it('back online: the queue is sent and the server answer replaces the local one', async () => {
    const local = localStore.forUser(USER)
    await local.saveShopping({
      categories: [],
      lists: [list()],
      products: [],
      fields: [],
    })
    await local.saveItems(LIST_ID, [MILK])
    await local.enqueue(
      { kind: 'item.check', id: MILK.id, listId: LIST_ID, checked: true },
      T,
    )
    online()
    const answer = {
      ...MILK,
      checked: true,
      checkedBy: USER,
      checkedAt: '2026-12-10T09:00:00.000Z',
      updatedAt: '2026-12-10T09:00:00.000Z',
    }
    repos.items.setChecked.mockResolvedValue(answer)
    // The server read may still have the old version: the newer one stays
    repos.items.listByList.mockResolvedValue([MILK])
    repos.items.listByLists.mockResolvedValue([MILK])

    const { result } = renderHook(() => useShopping(USER, HOUSE, LIST_ID))
    await waitFor(() =>
      expect(result.current.state.items?.rows).toEqual([answer]),
    )
    expect(repos.items.setChecked).toHaveBeenCalledWith(MILK.id, true)
    expect(result.current.sync.pending).toEqual([])
    expect(await local.readItems(LIST_ID)).toEqual([answer])
  })

  it('a list created offline opens empty, ready for items', async () => {
    const local = localStore.forUser(USER)
    await local.saveShopping({
      categories: [],
      lists: [],
      products: [],
      fields: [],
    })
    offline()

    const first = renderHook(() => useShopping(USER, HOUSE, null))
    await waitFor(() => expect(first.result.current.state.lists).toEqual([]))
    let id = ''
    await act(async () => {
      id = await first.result.current.actions.createList('Ferramenta')
    })
    expect(first.result.current.state.lists?.map((row) => row.name)).toEqual([
      'Ferramenta',
    ])
    first.unmount()

    const { result } = renderHook(() => useShopping(USER, HOUSE, id))
    await waitFor(() => expect(result.current.state.items?.rows).toEqual([]))
    expect(result.current.state.loadError).toBeNull()
  })
})
