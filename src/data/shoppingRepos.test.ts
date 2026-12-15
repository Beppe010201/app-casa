import { beforeEach, describe, expect, it, vi } from 'vitest'
import { categoriesRepo } from './categoriesRepo.ts'
import { DataError } from './errors.ts'
import { listItemsRepo } from './listItemsRepo.ts'
import { listsRepo } from './listsRepo.ts'
import { productsRepo } from './productsRepo.ts'
import { templatesRepo } from './templatesRepo.ts'
import {
  fail,
  fakeQueries,
  hasFilter,
  ok,
  stepArgs,
  type QueryCall,
  type QueryResult,
} from './testing/fakeSupabase.ts'

const HOUSE = '33333333-3333-4333-8333-333333333333'
const LIST = '44444444-4444-4444-8444-444444444444'
const ITEM = '55555555-5555-4555-8555-555555555555'
const CAT = '66666666-6666-4666-8666-666666666666'
const NEW_ID = '77777777-7777-4777-8777-777777777777'
const T = '2026-12-08T10:00:00+00:00'

const client = vi.hoisted(() => ({ from: undefined as unknown }))
vi.mock('./supabaseClient.ts', () => ({ getSupabase: () => client }))
const mocks = vi.hoisted(() => ({ newId: vi.fn() }))
vi.mock('@/lib/ids.ts', () => ({ newId: mocks.newId }))

let answer: (call: QueryCall) => QueryResult
let calls: QueryCall[]

beforeEach(() => {
  vi.restoreAllMocks()
  mocks.newId.mockReturnValue(NEW_ID)
  const fake = fakeQueries((call) => answer(call))
  client.from = fake.from
  calls = fake.calls
})

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (error) {
    if (error instanceof DataError) return error.code
    throw error
  }
  throw new Error('expected a DataError')
}

const categoryRow = {
  id: CAT,
  name: 'Pane',
  icon: '🥖',
  color: '#d97706',
  position: 1,
  updated_at: T,
}

const itemRow = {
  id: ITEM,
  list_id: LIST,
  name: 'Latte',
  quantity: 2,
  unit: 'l',
  category_id: CAT,
  product_id: NEW_ID,
  note: null,
  checked: false,
  checked_by: null,
  checked_at: null,
  custom_fields: {},
  position: 0,
  created_at: T,
  updated_at: T,
}

describe('categoriesRepo', () => {
  it('reads the categories of the house, in order', async () => {
    answer = () => ok([categoryRow])
    const result = await categoriesRepo.listAll(HOUSE)
    expect(result).toEqual([
      {
        id: CAT,
        name: 'Pane',
        icon: '🥖',
        color: '#d97706',
        position: 1,
        updatedAt: '2026-12-08T10:00:00.000Z',
      },
    ])
    expect(calls[0]!.table).toBe('shopping_categories')
    expect(stepArgs(calls[0]!, 'eq')).toEqual(['household_id', HOUSE])
    expect(stepArgs(calls[0]!, 'order')).toEqual(['position'])
  })

  it('creates with an id chosen by the app', async () => {
    answer = () => ok(categoryRow)
    await categoriesRepo.create({
      householdId: HOUSE,
      name: 'Pane',
      icon: '🥖',
      color: '#d97706',
      position: 1,
    })
    expect(stepArgs(calls[0]!, 'insert')).toEqual([
      {
        id: NEW_ID,
        household_id: HOUSE,
        name: 'Pane',
        icon: '🥖',
        color: '#d97706',
        position: 1,
      },
    ])
  })

  it('reports a name already used', async () => {
    answer = () => fail('23505', 'duplicate key value')
    expect(
      await codeOf(
        categoriesRepo.create({
          householdId: HOUSE,
          name: 'pane',
          icon: '🥖',
          color: '#d97706',
          position: 2,
        }),
      ),
    ).toBe('already_exists')
  })

  it('a category deleted meanwhile is "not found"', async () => {
    answer = () => ok(null)
    expect(await codeOf(categoriesRepo.update(CAT, { name: 'X' }))).toBe(
      'not_found',
    )
  })

  it('saves only the positions it receives', async () => {
    answer = () => ok(null)
    await categoriesRepo.setPositions([
      { id: CAT, position: 0 },
      { id: NEW_ID, position: 1 },
    ])
    expect(calls.map((call) => stepArgs(call, 'update'))).toEqual([
      [{ position: 0 }],
      [{ position: 1 }],
    ])
  })
})

describe('listsRepo', () => {
  it('a new list is a shopping list by default', async () => {
    answer = () =>
      ok({
        id: NEW_ID,
        name: 'Spesa',
        kind: 'shopping',
        template_id: null,
        archived: false,
        position: 0,
        created_at: T,
        updated_at: T,
      })
    const list = await listsRepo.create({
      householdId: HOUSE,
      name: 'Spesa',
      position: 0,
    })
    expect(list.kind).toBe('shopping')
    expect(stepArgs(calls[0]!, 'insert')).toEqual([
      {
        id: NEW_ID,
        household_id: HOUSE,
        name: 'Spesa',
        kind: 'shopping',
        template_id: null,
        position: 0,
      },
    ])
  })

  it('links a list to a template with the database column name', async () => {
    answer = () =>
      ok({
        id: LIST,
        name: 'Spesa',
        kind: 'shopping',
        template_id: NEW_ID,
        archived: false,
        position: 0,
        created_at: T,
        updated_at: T,
      })
    const list = await listsRepo.linkTemplate(LIST, NEW_ID)
    expect(list.templateId).toBe(NEW_ID)
    expect(stepArgs(calls[0]!, 'update')).toEqual([{ template_id: NEW_ID }])
    expect(hasFilter(calls[0]!, 'eq', 'id')).toBe(true)
  })

  it('a template of another house is refused by the database', async () => {
    answer = () => fail('23503', 'violates foreign key constraint')
    expect(await codeOf(listsRepo.linkTemplate(LIST, NEW_ID))).toBe('not_found')
  })
})

describe('listItemsRepo', () => {
  it('writes the database column names', async () => {
    answer = () => ok(itemRow)
    await listItemsRepo.update(ITEM, { categoryId: null, quantity: 1.5 })
    expect(stepArgs(calls[0]!, 'update')).toEqual([
      { category_id: null, quantity: 1.5 },
    ])
  })

  it('never sends who checked or when: the database writes them', async () => {
    answer = () => ok({ ...itemRow, checked: true, checked_at: T })
    const item = await listItemsRepo.setChecked(ITEM, true)
    expect(item.checkedAt).toBe('2026-12-08T10:00:00.000Z')
    expect(stepArgs(calls[0]!, 'update')).toEqual([{ checked: true }])
  })

  it('adds an item and returns the catalog link set by the database', async () => {
    answer = () => ok(itemRow)
    const item = await listItemsRepo.add({
      householdId: HOUSE,
      listId: LIST,
      name: 'Latte',
      quantity: 2,
      unit: 'l',
      categoryId: CAT,
      note: null,
    })
    expect(item.productId).toBe(NEW_ID)
    expect(stepArgs(calls[0]!, 'insert')).toEqual([
      {
        id: NEW_ID,
        household_id: HOUSE,
        list_id: LIST,
        name: 'Latte',
        quantity: 2,
        unit: 'l',
        category_id: CAT,
        note: null,
      },
    ])
  })

  it('"Togli i presi" deletes only those ids, if still checked, in that list', async () => {
    answer = () => ok(null)
    await listItemsRepo.removeChecked(LIST, [ITEM])
    const call = calls[0]!
    expect(call.steps.some((step) => step.method === 'delete')).toBe(true)
    expect(call.steps.filter((step) => step.method === 'eq')).toEqual([
      { method: 'eq', args: ['list_id', LIST] },
      { method: 'eq', args: ['checked', true] },
    ])
    expect(stepArgs(call, 'in')).toEqual(['id', [ITEM]])
  })

  it('asks nothing when there is nothing to do', async () => {
    await listItemsRepo.removeChecked(LIST, [])
    expect(await listItemsRepo.addMany([])).toEqual([])
    expect(calls).toHaveLength(0)
  })

  it('refuses a damaged row instead of showing it', async () => {
    answer = () => ok([{ ...itemRow, checked: 'sì' }])
    expect(await codeOf(listItemsRepo.listByList(LIST))).toBe('unknown')
  })

  it('an item in a list deleted meanwhile is "not found"', async () => {
    answer = () => fail('23503', 'violates foreign key constraint')
    expect(
      await codeOf(
        listItemsRepo.add({
          householdId: HOUSE,
          listId: LIST,
          name: 'Latte',
          quantity: null,
          unit: null,
          categoryId: null,
          note: null,
        }),
      ),
    ).toBe('not_found')
  })
})

describe('productsRepo', () => {
  it('reads the catalog, most used first', async () => {
    answer = () =>
      ok([
        {
          id: NEW_ID,
          name: 'Latte',
          category_id: null,
          default_quantity: '2.000',
          default_unit: 'l',
          use_count: 4,
          last_used_at: T,
          updated_at: T,
        },
      ])
    const [product] = await productsRepo.listAll(HOUSE)
    expect(product).toMatchObject({ defaultQuantity: 2, useCount: 4 })
    expect(stepArgs(calls[0]!, 'order')).toEqual([
      'use_count',
      { ascending: false },
    ])
  })

  it('writes the database column names', async () => {
    answer = () => ok(null)
    await codeOf(
      productsRepo.update(NEW_ID, { defaultUnit: null, categoryId: CAT }),
    )
    expect(stepArgs(calls[0]!, 'update')).toEqual([
      { category_id: CAT, default_unit: null },
    ])
  })
})

describe('templatesRepo', () => {
  it('saves list templates with version 2', async () => {
    answer = () =>
      ok({
        id: NEW_ID,
        name: 'Settimana',
        description: null,
        payload: { items: [], fields: [] },
        schema_version: 2,
        updated_at: T,
      })
    const template = await templatesRepo.create({
      householdId: HOUSE,
      name: 'Settimana',
      description: null,
      content: { items: [], fields: [] },
    })
    expect(template.content).toEqual({ items: [], fields: [] })
    expect(stepArgs(calls[0]!, 'insert')).toEqual([
      {
        id: NEW_ID,
        household_id: HOUSE,
        target_type: 'list',
        name: 'Settimana',
        description: null,
        payload: { items: [], fields: [] },
        schema_version: 2,
      },
    ])
  })

  it('refuses invalid content before sending it', async () => {
    const content = {
      items: [
        {
          name: '',
          quantity: null,
          unit: null,
          categoryId: null,
          categoryName: null,
          note: null,
          customFields: {},
        },
      ],
      fields: [],
    }
    expect(
      await codeOf(
        templatesRepo.create({
          householdId: HOUSE,
          name: 'X',
          description: null,
          content,
        }),
      ),
    ).toBe('invalid_request')
    expect(calls).toHaveLength(0)
  })

  it('replaces the content with version 2', async () => {
    const content = {
      items: [
        {
          name: 'Latte',
          quantity: 2,
          unit: 'l',
          categoryId: null,
          categoryName: null,
          note: null,
          customFields: {},
        },
      ],
      fields: [],
    }
    answer = () =>
      ok({
        id: NEW_ID,
        name: 'Settimana',
        description: null,
        payload: content,
        schema_version: 2,
        updated_at: T,
      })
    const template = await templatesRepo.replaceContent(NEW_ID, content)
    expect(template.content).toEqual(content)
    expect(stepArgs(calls[0]!, 'update')).toEqual([
      { payload: content, schema_version: 2 },
    ])
    expect(hasFilter(calls[0]!, 'eq', 'id')).toBe(true)
  })

  it('replacing a template deleted meanwhile → not_found', async () => {
    answer = () => ok(null)
    expect(
      await codeOf(
        templatesRepo.replaceContent(NEW_ID, { items: [], fields: [] }),
      ),
    ).toBe('not_found')
  })

  it('reads only list templates', async () => {
    answer = () => ok([])
    await templatesRepo.listAll(HOUSE)
    expect(hasFilter(calls[0]!, 'eq', 'target_type')).toBe(true)
  })
})
