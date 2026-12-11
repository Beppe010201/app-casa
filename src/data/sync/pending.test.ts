import { describe, expect, it } from 'vitest'
import { item, list, LIST_ID, T } from '@/features/shopping/testing/fixtures.ts'
import type { PendingOperation, QueuedOperation } from './operations.ts'
import {
  itemsWithPending,
  listsWithPending,
  statusesWithPending,
} from './pending.ts'
import { EVENT_ID, status } from '@/features/calendar/testing/fixtures.ts'

const USER = '11111111-1111-4111-8111-111111111111'
const HOUSE = '33333333-3333-4333-8333-333333333333'
const OTHER_LIST = '55555555-5555-4555-8555-555555555555'
const QUEUED = '2026-12-10T08:00:00.000Z'
const ID_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const ID_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const ID_NEW = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'

function queue(...operations: PendingOperation[]): QueuedOperation[] {
  return operations.map((operation, index) => ({
    seq: index + 1,
    operation,
    queuedAt: QUEUED,
    attempts: 0,
  }))
}

const milk = item(ID_A, 'Latte')
const bread = item(ID_B, 'Pane', { checked: true, checkedAt: T })

const add = (listId = LIST_ID): PendingOperation => ({
  kind: 'item.add',
  item: {
    id: ID_NEW,
    householdId: HOUSE,
    listId,
    name: 'Uova',
    quantity: 6,
    unit: null,
    categoryId: null,
    note: null,
  },
  listName: 'Spesa',
})

describe('itemsWithPending', () => {
  it('with an empty queue shows the server data as it is', () => {
    expect(itemsWithPending([milk, bread], [], LIST_ID, USER)).toEqual([
      milk,
      bread,
    ])
  })

  it('shows an item added offline, only in its own list and only once', () => {
    const shown = itemsWithPending([milk], queue(add()), LIST_ID, USER)
    expect(shown.at(-1)).toMatchObject({
      id: ID_NEW,
      name: 'Uova',
      quantity: 6,
      checked: false,
      createdAt: QUEUED,
    })
    expect(
      itemsWithPending([milk], queue(add(OTHER_LIST)), LIST_ID, USER),
    ).toEqual([milk])

    // Already on the server, the queue not yet emptied: no double
    const arrived = item(ID_NEW, 'Uova')
    expect(itemsWithPending([arrived], queue(add()), LIST_ID, USER)).toEqual([
      arrived,
    ])
  })

  it('applies changes and checks in order, on top of the server data', () => {
    const shown = itemsWithPending(
      [milk],
      queue(
        {
          kind: 'item.update',
          id: ID_A,
          listId: LIST_ID,
          changes: { note: 'intero' },
        },
        { kind: 'item.check', id: ID_A, listId: LIST_ID, checked: true },
        {
          kind: 'item.update',
          id: ID_A,
          listId: LIST_ID,
          changes: { quantity: 2 },
        },
      ),
      LIST_ID,
      USER,
    )
    expect(shown).toEqual([
      {
        ...milk,
        note: 'intero',
        quantity: 2,
        checked: true,
        checkedBy: USER,
        checkedAt: QUEUED,
      },
    ])
  })

  it('unchecking clears who and when', () => {
    const shown = itemsWithPending(
      [bread],
      queue({ kind: 'item.check', id: ID_B, listId: LIST_ID, checked: false }),
      LIST_ID,
      USER,
    )
    expect(shown[0]).toMatchObject({
      checked: false,
      checkedBy: null,
      checkedAt: null,
    })
  })

  it('a change to an item deleted meanwhile does not bring it back', () => {
    expect(
      itemsWithPending(
        [],
        queue({ kind: 'item.check', id: ID_A, listId: LIST_ID, checked: true }),
        LIST_ID,
        USER,
      ),
    ).toEqual([])
  })

  it('removes deleted items, and with "Togli i presi" only those still checked', () => {
    const egg = item(ID_NEW, 'Uova', { checked: true, checkedAt: T })
    const shown = itemsWithPending(
      [milk, bread, egg],
      queue(
        { kind: 'item.remove', id: ID_A, listId: LIST_ID },
        { kind: 'item.check', id: ID_NEW, listId: LIST_ID, checked: false },
        { kind: 'item.removeChecked', listId: LIST_ID, ids: [ID_B, ID_NEW] },
      ),
      LIST_ID,
      USER,
    )
    expect(shown.map((row) => row.id)).toEqual([ID_NEW])
  })
})

describe('listsWithPending', () => {
  it('shows lists created offline and changes to names and archiving', () => {
    const shown = listsWithPending(
      [list()],
      queue(
        {
          kind: 'list.create',
          list: {
            id: OTHER_LIST,
            householdId: HOUSE,
            name: 'Ferramenta',
            kind: 'shopping',
            position: 1,
          },
        },
        { kind: 'list.update', id: LIST_ID, changes: { archived: true } },
        { kind: 'list.update', id: OTHER_LIST, changes: { name: 'Brico' } },
      ),
    )
    expect(shown).toEqual([
      list({ archived: true }),
      {
        id: OTHER_LIST,
        name: 'Brico',
        kind: 'shopping',
        templateId: null,
        archived: false,
        position: 1,
        createdAt: QUEUED,
        updatedAt: QUEUED,
      },
    ])
  })
})

describe('statusesWithPending', () => {
  const done = (occurrenceKey: string, value: boolean): PendingOperation => ({
    kind: 'occurrence.done',
    id: ID_NEW,
    householdId: HOUSE,
    eventId: EVENT_ID,
    occurrenceKey,
    done: value,
  })

  it('a new "done" appears with the id chosen on the device', () => {
    expect(
      statusesWithPending([], queue(done('2027-01-11', true)), USER),
    ).toEqual([
      {
        id: ID_NEW,
        eventId: EVENT_ID,
        occurrenceKey: '2027-01-11',
        done: true,
        doneBy: USER,
        doneAt: QUEUED,
        updatedAt: QUEUED,
      },
    ])
  })

  it('changes an existing row; the last change in the queue wins', () => {
    const saved = status('2027-01-04', true)
    const shown = statusesWithPending(
      [saved],
      queue(done('2027-01-04', false), done('2027-01-04', true)),
      USER,
    )
    expect(shown).toEqual([
      { ...saved, done: true, doneBy: USER, doneAt: QUEUED },
    ])
    expect(
      statusesWithPending([saved], queue(done('2027-01-04', false)), USER),
    ).toEqual([{ ...saved, done: false, doneBy: null, doneAt: null }])
  })

  it('ignores the shopping changes', () => {
    const saved = [status('2027-01-04', true)]
    expect(statusesWithPending(saved, queue(add()), USER)).toEqual(saved)
  })
})
