import { describe, expect, it, vi } from 'vitest'
import type { PendingOperation } from '@/data/sync/operations.ts'
import { changedFields, createShoppingActions } from './shoppingActions.ts'
import { DAIRY_ID, HOUSE, item, list, LIST_ID } from './testing/fixtures.ts'

const MILK = item('i1', 'Latte', { quantity: 2, unit: 'l' })
const FIELDS = {
  name: 'Latte',
  quantity: 2,
  unit: 'l',
  categoryId: null,
  note: null,
}

function setup() {
  const queued: PendingOperation[] = []
  const actions = createShoppingActions(HOUSE, async (operation) => {
    queued.push(operation)
  })
  return { actions, queued }
}

describe('changedFields', () => {
  it('keeps only the fields with a different value', () => {
    expect(changedFields(MILK, FIELDS)).toEqual({})
    expect(
      changedFields(MILK, { ...FIELDS, note: 'intero', categoryId: DAIRY_ID }),
    ).toEqual({ note: 'intero', categoryId: DAIRY_ID })
    expect(changedFields(MILK, { ...FIELDS, quantity: null })).toEqual({
      quantity: null,
    })
  })

  it('custom fields: the whole set, only when different (any key order)', () => {
    const item = { ...MILK, customFields: { marca: 'A', bio: true } }
    expect(
      changedFields(item, {
        ...FIELDS,
        customFields: { bio: true, marca: 'A' },
      }),
    ).toEqual({})
    expect(
      changedFields(item, { ...FIELDS, customFields: { marca: 'B' } }),
    ).toEqual({ customFields: { marca: 'B' } })
    // Not given: unchanged
    expect(changedFields(item, FIELDS)).toEqual({})
  })
})

describe('shopping actions', () => {
  it('a new item gets its id here and carries the list name', async () => {
    const { actions, queued } = setup()
    await actions.addItem(list(), FIELDS)
    expect(queued).toEqual([
      {
        kind: 'item.add',
        item: {
          ...FIELDS,
          id: expect.any(String),
          householdId: HOUSE,
          listId: LIST_ID,
        },
        listName: 'Spesa settimanale',
      },
    ])
  })

  it('a change with nothing different puts nothing in the queue', async () => {
    const { actions, queued } = setup()
    await actions.updateItem(MILK, FIELDS)
    await actions.removeChecked(LIST_ID, [])
    expect(queued).toEqual([])
    await actions.updateItem(MILK, { ...FIELDS, name: 'Latte intero' })
    expect(queued).toEqual([
      {
        kind: 'item.update',
        id: 'i1',
        listId: LIST_ID,
        changes: { name: 'Latte intero' },
      },
    ])
  })

  it('checks, deletions and lists', async () => {
    const { actions, queued } = setup()
    await actions.setChecked(MILK, true)
    await actions.removeItem(MILK)
    await actions.removeChecked(LIST_ID, ['i1'])
    const id = await actions.createList('Ferramenta')
    await actions.updateList(list(), { archived: true })
    expect(queued).toEqual([
      { kind: 'item.check', id: 'i1', listId: LIST_ID, checked: true },
      { kind: 'item.remove', id: 'i1', listId: LIST_ID },
      { kind: 'item.removeChecked', listId: LIST_ID, ids: ['i1'] },
      {
        kind: 'list.create',
        list: {
          id,
          householdId: HOUSE,
          name: 'Ferramenta',
          kind: 'shopping',
          position: 0,
        },
      },
      { kind: 'list.update', id: LIST_ID, changes: { archived: true } },
    ])
  })

  it('an error of the queue reaches the caller', async () => {
    const actions = createShoppingActions(HOUSE, () =>
      Promise.reject(new Error('storage')),
    )
    await expect(actions.setChecked(MILK, true)).rejects.toThrow('storage')
    expect(vi.isMockFunction(actions.setChecked)).toBe(false)
  })
})
