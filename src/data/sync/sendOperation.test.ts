import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  EVENT_ID,
  sectionItem,
  status,
} from '@/features/calendar/testing/fixtures.ts'
import { item, list, LIST_ID } from '@/features/shopping/testing/fixtures.ts'
import { DataError, type DataErrorCode } from '../errors.ts'
import type { PendingOperation } from './operations.ts'
import {
  classifyError,
  MAX_UNKNOWN_ATTEMPTS,
  sendOperation,
} from './sendOperation.ts'

const { items, lists, events, sections } = vi.hoisted(() => ({
  events: { setDone: vi.fn() },
  sections: { setItemChecked: vi.fn() },
  items: {
    add: vi.fn(),
    update: vi.fn(),
    setChecked: vi.fn(),
    remove: vi.fn(),
    removeChecked: vi.fn(),
  },
  lists: { create: vi.fn(), update: vi.fn() },
}))

vi.mock('../listItemsRepo.ts', () => ({ listItemsRepo: items }))
vi.mock('../listsRepo.ts', () => ({ listsRepo: lists }))
vi.mock('../eventsRepo.ts', () => ({ eventsRepo: events }))
vi.mock('../projectSectionsRepo.ts', () => ({
  projectSectionsRepo: sections,
}))

const HOUSE = '33333333-3333-4333-8333-333333333333'
const ITEM_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const CATEGORY = '66666666-6666-4666-8666-666666666666'
const MILK = item(ITEM_ID, 'Latte')

const ADD: PendingOperation = {
  kind: 'item.add',
  item: {
    id: ITEM_ID,
    householdId: HOUSE,
    listId: LIST_ID,
    name: 'Latte',
    quantity: null,
    unit: null,
    categoryId: CATEGORY,
    note: null,
  },
  listName: 'Spesa',
}

const error = (code: DataErrorCode) => new DataError(code)

beforeEach(() => {
  vi.resetAllMocks()
})

describe('sendOperation', () => {
  it('adds an item with the id chosen on the device', async () => {
    items.add.mockResolvedValue(MILK)
    expect(await sendOperation(ADD, 0)).toEqual({
      kind: 'done',
      change: { table: 'items', kind: 'upsert', row: MILK },
    })
    expect(items.add).toHaveBeenCalledWith(ADD.kind === 'item.add' && ADD.item)
  })

  it('an item already on the server (answer lost) counts as done', async () => {
    items.add.mockRejectedValue(error('already_exists'))
    expect(await sendOperation(ADD, 2)).toEqual({ kind: 'done', change: null })
  })

  it('with a category deleted meanwhile, the item goes in "Senza categoria"', async () => {
    items.add
      .mockRejectedValueOnce(error('not_found'))
      .mockResolvedValueOnce(MILK)
    expect((await sendOperation(ADD, 0)).kind).toBe('done')
    expect(items.add).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryId: null }),
    )
  })

  it('with the list deleted meanwhile, the item is discarded with a notice', async () => {
    items.add.mockRejectedValue(error('not_found'))
    expect(await sendOperation(ADD, 0)).toEqual({
      kind: 'discard',
      reason: 'list_deleted',
    })
    expect(items.add).toHaveBeenCalledTimes(2)
  })

  it('sends only the changed fields; without the category if it is gone', async () => {
    items.update
      .mockRejectedValueOnce(error('not_found'))
      .mockResolvedValueOnce(MILK)
    const operation: PendingOperation = {
      kind: 'item.update',
      id: ITEM_ID,
      listId: LIST_ID,
      changes: { note: 'intero', categoryId: CATEGORY },
    }
    expect((await sendOperation(operation, 0)).kind).toBe('done')
    expect(items.update).toHaveBeenNthCalledWith(1, ITEM_ID, {
      note: 'intero',
      categoryId: CATEGORY,
    })
    expect(items.update).toHaveBeenNthCalledWith(2, ITEM_ID, { note: 'intero' })
  })

  it('a change to an item deleted meanwhile is dropped silently', async () => {
    items.setChecked.mockRejectedValue(error('not_found'))
    const operation: PendingOperation = {
      kind: 'item.check',
      id: ITEM_ID,
      listId: LIST_ID,
      checked: true,
    }
    expect(await sendOperation(operation, 0)).toEqual({
      kind: 'discard',
      reason: 'gone',
    })
  })

  it('deletions and "Togli i presi" are sent as they are', async () => {
    items.remove.mockResolvedValue(undefined)
    items.removeChecked.mockResolvedValue(undefined)
    expect(
      await sendOperation(
        { kind: 'item.remove', id: ITEM_ID, listId: LIST_ID },
        0,
      ),
    ).toEqual({
      kind: 'done',
      change: { table: 'items', kind: 'delete', id: ITEM_ID },
    })
    await sendOperation(
      { kind: 'item.removeChecked', listId: LIST_ID, ids: [ITEM_ID] },
      0,
    )
    expect(items.removeChecked).toHaveBeenCalledWith(LIST_ID, [ITEM_ID])
  })

  it('creates and changes lists; a list already created counts as done', async () => {
    const created = list()
    lists.create.mockResolvedValueOnce(created)
    const create: PendingOperation = {
      kind: 'list.create',
      list: {
        id: LIST_ID,
        householdId: HOUSE,
        name: 'Spesa',
        kind: 'shopping',
        position: 0,
      },
    }
    expect(await sendOperation(create, 0)).toEqual({
      kind: 'done',
      change: { table: 'lists', kind: 'upsert', row: created },
    })
    lists.create.mockRejectedValueOnce(error('already_exists'))
    expect(await sendOperation(create, 1)).toEqual({
      kind: 'done',
      change: null,
    })
    lists.update.mockResolvedValue(created)
    await sendOperation(
      { kind: 'list.update', id: LIST_ID, changes: { archived: true } },
      0,
    )
    expect(lists.update).toHaveBeenCalledWith(LIST_ID, { archived: true })
  })

  const DONE: PendingOperation = {
    kind: 'occurrence.done',
    id: ITEM_ID,
    householdId: HOUSE,
    eventId: EVENT_ID,
    occurrenceKey: '2027-01-11',
    done: true,
  }

  it('marks an occurrence done with the id chosen on the device', async () => {
    const row = status('2027-01-11', true)
    events.setDone.mockResolvedValue(row)
    expect(await sendOperation(DONE, 0)).toEqual({
      kind: 'done',
      change: { table: 'statuses', kind: 'upsert', row },
    })
    expect(events.setDone).toHaveBeenCalledWith({
      id: ITEM_ID,
      householdId: HOUSE,
      eventId: EVENT_ID,
      occurrenceKey: '2027-01-11',
      done: true,
    })
  })

  it('"done" of an event deleted meanwhile is dropped silently', async () => {
    events.setDone.mockRejectedValue(error('not_allowed'))
    expect(await sendOperation(DONE, 0)).toEqual({
      kind: 'discard',
      reason: 'gone',
    })
    events.setDone.mockRejectedValue(error('not_found'))
    expect(await sendOperation(DONE, 0)).toEqual({
      kind: 'discard',
      reason: 'gone',
    })
  })

  const CHECK_SECTION_ITEM: PendingOperation = {
    kind: 'sectionItem.check',
    id: ITEM_ID,
    checked: true,
  }

  it('checks a section item; the answer goes to the section items', async () => {
    const row = sectionItem(ITEM_ID, 'Valigia', { checked: true })
    sections.setItemChecked.mockResolvedValue(row)
    expect(await sendOperation(CHECK_SECTION_ITEM, 0)).toEqual({
      kind: 'done',
      change: { table: 'sectionItems', kind: 'upsert', row },
    })
    expect(sections.setItemChecked).toHaveBeenCalledWith(ITEM_ID, true)
  })

  it('a check of an item no longer visible is dropped silently', async () => {
    sections.setItemChecked.mockRejectedValue(error('not_allowed'))
    expect(await sendOperation(CHECK_SECTION_ITEM, 0)).toEqual({
      kind: 'discard',
      reason: 'gone',
    })
  })
})

describe('classifyError', () => {
  const check: PendingOperation = {
    kind: 'item.check',
    id: ITEM_ID,
    listId: LIST_ID,
    checked: true,
  }

  it.each([
    ['network', { kind: 'retry' }],
    ['not_signed_in', { kind: 'retry' }],
    ['rate_limited', { kind: 'retry' }],
    ['not_found', { kind: 'discard', reason: 'gone' }],
    ['not_allowed', { kind: 'discard', reason: 'refused' }],
    ['invalid_request', { kind: 'discard', reason: 'refused' }],
  ] as const)('%s → %j', (code, outcome) => {
    expect(classifyError(check, error(code), 0)).toEqual(outcome)
  })

  it('network errors never discard, even after many attempts', () => {
    expect(classifyError(check, error('network'), 1000)).toEqual({
      kind: 'retry',
    })
  })

  it('unexpected errors are retried a few times, then discarded', () => {
    const last = MAX_UNKNOWN_ATTEMPTS - 1
    expect(classifyError(check, error('unknown'), last - 1)).toEqual({
      kind: 'retry',
    })
    expect(classifyError(check, new Error('boom'), last)).toEqual({
      kind: 'discard',
      reason: 'failed',
    })
  })
})
