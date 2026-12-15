import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from '@/data/errors.ts'
import type { ShoppingCategory, ShoppingList } from '@/data/types.ts'
import { createListFromTemplate } from './listFromTemplate.ts'

const lists = vi.hoisted(() => ({ create: vi.fn(), remove: vi.fn() }))
const items = vi.hoisted(() => ({ addMany: vi.fn() }))
vi.mock('@/data/listsRepo.ts', () => ({ listsRepo: lists }))
vi.mock('@/data/listItemsRepo.ts', () => ({ listItemsRepo: items }))
const fields = vi.hoisted(() => ({ createMany: vi.fn() }))
vi.mock('@/data/fieldDefinitionsRepo.ts', () => ({
  fieldDefinitionsRepo: fields,
}))

const HOUSE = '33333333-3333-4333-8333-333333333333'
const TEMPLATE = '88888888-8888-4888-8888-888888888888'
const OLD_CAT = '99999999-9999-4999-8999-999999999999'
const T = '2026-12-09T10:00:00.000Z'

const DAIRY: ShoppingCategory = {
  id: '66666666-6666-4666-8666-666666666666',
  name: 'Latticini',
  icon: '🥛',
  color: '#2563eb',
  position: 0,
  updatedAt: T,
}

const LIST: ShoppingList = {
  id: '44444444-4444-4444-8444-444444444444',
  name: 'Settimana',
  kind: 'shopping',
  templateId: TEMPLATE,
  archived: false,
  position: 0,
  createdAt: T,
  updatedAt: T,
}

const content = {
  items: [
    {
      name: 'Latte',
      quantity: 2,
      unit: 'l',
      // Category deleted and made again: found by name
      categoryId: OLD_CAT,
      categoryName: 'latticini',
      note: null,
      customFields: {},
    },
  ],
  fields: [],
}

const input = {
  householdId: HOUSE,
  name: 'Settimana',
  templateId: TEMPLATE,
  content,
  categories: [DAIRY],
}

beforeEach(() => {
  vi.resetAllMocks()
  lists.create.mockResolvedValue(LIST)
  lists.remove.mockResolvedValue(undefined)
})

describe('createListFromTemplate', () => {
  it('makes the list linked to the template, then its items', async () => {
    items.addMany.mockResolvedValue([])
    expect(await createListFromTemplate(input)).toBe(LIST)
    expect(lists.create).toHaveBeenCalledWith({
      householdId: HOUSE,
      name: 'Settimana',
      templateId: TEMPLATE,
      position: 0,
    })
    expect(items.addMany).toHaveBeenCalledWith([
      {
        householdId: HOUSE,
        listId: LIST.id,
        name: 'Latte',
        quantity: 2,
        unit: 'l',
        categoryId: DAIRY.id,
        note: null,
        customFields: {},
      },
    ])
    expect(lists.remove).not.toHaveBeenCalled()
  })

  it('if the items fail, deletes the new list and passes the error on', async () => {
    items.addMany.mockRejectedValue(new DataError('network'))
    await expect(createListFromTemplate(input)).rejects.toMatchObject({
      code: 'network',
    })
    expect(lists.remove).toHaveBeenCalledWith(LIST.id)
  })

  it('the first error is passed on even if deleting fails too', async () => {
    items.addMany.mockRejectedValue(new DataError('network'))
    lists.remove.mockRejectedValue(new DataError('unknown'))
    await expect(createListFromTemplate(input)).rejects.toMatchObject({
      code: 'network',
    })
  })

  it('if the list cannot be made, nothing else happens', async () => {
    lists.create.mockRejectedValue(new DataError('not_allowed'))
    await expect(createListFromTemplate(input)).rejects.toMatchObject({
      code: 'not_allowed',
    })
    expect(items.addMany).not.toHaveBeenCalled()
  })
})
