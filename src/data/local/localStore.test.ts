import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BREAD,
  DAIRY,
  item,
  list,
  LIST_ID,
  T,
} from '@/features/shopping/testing/fixtures.ts'
import {
  calendar,
  wasteType,
  CANCELLED,
  field,
  project,
  section,
  sectionItem,
  status,
  weeklyEvent,
} from '@/features/calendar/testing/fixtures.ts'
import type { ListTemplate, Product } from '../types.ts'
import { localDbName, localStore } from './localStore.ts'

const ME = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const LATER = '2026-12-09T11:00:00.000Z'
const EARLIER = '2026-12-09T09:00:00.000Z'
const OTHER_LIST = '55555555-5555-4555-8555-555555555555'

const SESSION = {
  profile: { userId: ME, displayName: 'Prova Uno', timezone: 'Europe/Rome' },
  household: {
    household: { id: '33333333-3333-4333-8333-333333333333', name: 'Casa' },
    members: [{ userId: ME, role: 'owner' as const, displayName: 'Prova Uno' }],
  },
}

function product(id: string, name: string, useCount: number): Product {
  return {
    id,
    name,
    categoryId: null,
    defaultQuantity: null,
    defaultUnit: null,
    useCount,
    lastUsedAt: null,
    updatedAt: T,
  }
}

const MILK = product('88888888-8888-4888-8888-888888888888', 'Latte', 1)
const EGGS = product('99999999-9999-4999-8999-999999999999', 'Uova', 5)

const TEMPLATE: ListTemplate = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  name: 'Settimana',
  description: null,
  content: {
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
  },
  updatedAt: T,
}

const snapshot = {
  categories: [DAIRY, BREAD],
  lists: [list()],
  products: [MILK, EGGS],
  fields: [],
}

/** Writes straight into the database, as an older app version could have. */
async function writeRaw(userId: string, table: string, row: object) {
  const db = new Dexie(localDbName(userId))
  await db.open()
  await db.table(table).put(row)
  db.close()
}

afterEach(async () => {
  for (const userId of [ME, OTHER]) await localStore.remove(userId)
  vi.unstubAllGlobals()
})

describe('local copy: session', () => {
  it('is empty at first, then gives back what was saved', async () => {
    const store = localStore.forUser(ME)
    expect(await store.readSession()).toBeNull()

    await store.saveSession(SESSION)
    expect(await store.readSession()).toEqual(SESSION)
  })

  it('never gives back the session of another user', async () => {
    await localStore.forUser(ME).saveSession({
      ...SESSION,
      profile: { ...SESSION.profile, userId: OTHER },
    })
    expect(await localStore.forUser(ME).readSession()).toBeNull()
  })

  it('ignores a session that does not match the expected shape', async () => {
    await localStore.forUser(ME).saveSession(SESSION)
    await writeRaw(ME, 'meta', { key: 'session', value: { profile: {} } })
    expect(await localStore.forUser(ME).readSession()).toBeNull()
  })
})

describe('local copy: categories, lists and products', () => {
  it('is empty before the first save, then sorted like the server', async () => {
    const store = localStore.forUser(ME)
    expect(await store.readShopping()).toBeNull()

    await store.saveShopping(snapshot)
    expect(await store.readShopping()).toEqual({
      categories: [BREAD, DAIRY],
      lists: [list()],
      products: [EGGS, MILK],
      fields: [],
    })
  })

  it('a fresh read removes rows deleted meanwhile but keeps newer ones', async () => {
    const store = localStore.forUser(ME)
    await store.saveShopping(snapshot)
    const renamed = { ...DAIRY, name: 'Latte e formaggi', updatedAt: LATER }
    await store.applyChange({
      table: 'categories',
      kind: 'upsert',
      row: renamed,
    })

    // The read started before the rename and no longer has the bread
    await store.saveShopping({ ...snapshot, categories: [DAIRY] })
    expect((await store.readShopping())?.categories).toEqual([renamed])
  })

  it('counts as not saved when a row cannot be read', async () => {
    const store = localStore.forUser(ME)
    await store.saveShopping(snapshot)
    await writeRaw(ME, 'lists', { id: OTHER_LIST, name: 42 })
    expect(await store.readShopping()).toBeNull()
  })
})

describe('local copy: items', () => {
  const milk = item('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Latte')
  const bread = item('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Pane', {
    createdAt: LATER,
  })

  it('are kept per list, in the order they were added', async () => {
    const store = localStore.forUser(ME)
    expect(await store.readItems(LIST_ID)).toBeNull()

    await store.saveItems(LIST_ID, [bread, milk])
    await store.saveItems(OTHER_LIST, [])
    expect(await store.readItems(LIST_ID)).toEqual([milk, bread])
    expect(await store.readItems(OTHER_LIST)).toEqual([])
  })

  it('a fresh read replaces them, keeping a newer version', async () => {
    const store = localStore.forUser(ME)
    await store.saveItems(LIST_ID, [milk, bread])
    const checked = { ...milk, checked: true, updatedAt: LATER }
    await store.applyChange({ table: 'items', kind: 'upsert', row: checked })

    await store.saveItems(LIST_ID, [milk])
    expect(await store.readItems(LIST_ID)).toEqual([checked])
  })

  it('go away when their list is archived or deleted', async () => {
    const store = localStore.forUser(ME)
    await store.saveShopping({
      ...snapshot,
      lists: [list(), list({ id: OTHER_LIST, name: 'Ferramenta' })],
    })
    await store.saveItems(LIST_ID, [milk])
    await store.saveItems(OTHER_LIST, [{ ...bread, listId: OTHER_LIST }])

    await store.applyChange({
      table: 'lists',
      kind: 'upsert',
      row: list({ archived: true, updatedAt: LATER }),
    })
    expect(await store.readItems(LIST_ID)).toBeNull()

    await store.saveShopping({ ...snapshot, lists: [list()] })
    expect(await store.readItems(OTHER_LIST)).toBeNull()
  })
})

describe('local copy: changes', () => {
  it('an older version never replaces a newer one; deletions remove', async () => {
    const store = localStore.forUser(ME)
    await store.saveShopping(snapshot)
    const older = { ...MILK, name: 'Latte vecchio', updatedAt: EARLIER }
    const newer = { ...MILK, useCount: 2, updatedAt: LATER }

    await store.applyChange({ table: 'products', kind: 'upsert', row: older })
    await store.applyChange({ table: 'products', kind: 'upsert', row: newer })
    await store.applyChange({ table: 'products', kind: 'upsert', row: older })
    await store.applyChange({ table: 'products', kind: 'delete', id: EGGS.id })
    await store.applyChange({ table: 'products', kind: 'delete', id: OTHER })

    expect((await store.readShopping())?.products).toEqual([newer])
  })
})

describe('local copy: templates', () => {
  it('are empty before the first save, then given back by name', async () => {
    const store = localStore.forUser(ME)
    expect(await store.readTemplates()).toBeNull()

    const unreadable = {
      ...TEMPLATE,
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      name: 'Arredi',
      content: null,
    }
    await store.saveTemplates([TEMPLATE, unreadable])
    expect(await store.readTemplates()).toEqual([unreadable, TEMPLATE])

    await store.saveTemplates([])
    expect(await store.readTemplates()).toEqual([])
  })
})

describe('local copy: users', () => {
  it('each user has a separate copy', async () => {
    await localStore.forUser(ME).saveShopping(snapshot)
    expect(await localStore.forUser(OTHER).readShopping()).toBeNull()
    expect(await localStore.forUser(ME).readShopping()).not.toBeNull()
  })

  it('remove deletes everything of that user', async () => {
    const store = localStore.forUser(ME)
    await store.saveSession(SESSION)
    await store.saveShopping(snapshot)

    await localStore.remove(ME)
    expect(await Dexie.getDatabaseNames()).not.toContain(localDbName(ME))
    expect(await localStore.forUser(ME).readSession()).toBeNull()
  })

  it('prepare deletes the copies of other users and asks to keep this one', async () => {
    const persist = vi.fn().mockResolvedValue(true)
    vi.stubGlobal('navigator', { storage: { persist } })
    await localStore.forUser(OTHER).saveShopping(snapshot)
    await localStore.forUser(ME).saveShopping(snapshot)

    await localStore.prepare(ME)
    const names = await Dexie.getDatabaseNames()
    expect(names).toContain(localDbName(ME))
    expect(names).not.toContain(localDbName(OTHER))
    expect(persist).toHaveBeenCalledOnce()
  })
})

describe('local copy: queue of changes', () => {
  const check = (id: string) => ({
    kind: 'item.check' as const,
    id,
    listId: LIST_ID,
    checked: true,
  })
  const ID_A = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
  const ID_B = 'ffffffff-ffff-4fff-8fff-ffffffffffff'

  it('keeps the changes in the order they were made', async () => {
    const store = localStore.forUser(ME)
    expect(await store.readQueue()).toEqual({ queue: [], unreadable: 0 })

    const first = await store.enqueue(check(ID_A), T)
    const second = await store.enqueue(check(ID_B), LATER)
    expect(second.seq).toBeGreaterThan(first.seq)
    expect((await store.readQueue()).queue).toEqual([first, second])
  })

  it('counts failed attempts and removes a finished change with its answer', async () => {
    const store = localStore.forUser(ME)
    await store.saveItems(LIST_ID, [item(ID_A, 'Latte')])
    const entry = await store.enqueue(check(ID_A), T)
    await store.countAttempt(entry.seq)
    expect((await store.readQueue()).queue[0]?.attempts).toBe(1)

    const answer = item(ID_A, 'Latte', { checked: true, updatedAt: LATER })
    await store.finish(entry.seq, {
      table: 'items',
      kind: 'upsert',
      row: answer,
    })
    expect((await store.readQueue()).queue).toEqual([])
    expect(await store.readItems(LIST_ID)).toEqual([answer])
  })

  it('removes and counts records it cannot read', async () => {
    const store = localStore.forUser(ME)
    const good = await store.enqueue(check(ID_A), T)
    await writeRaw(ME, 'outbox', {
      operation: { kind: 'item.fly' },
      attempts: 0,
    })
    expect(await store.readQueue()).toEqual({ queue: [good], unreadable: 1 })
    expect(await store.readQueue()).toEqual({ queue: [good], unreadable: 0 })
  })

  it('survives closing the app and goes away with "Esci"', async () => {
    await localStore.forUser(ME).enqueue(check(ID_A), T)
    await localStore.remove(OTHER) // another user: closes nothing of mine
    expect((await localStore.forUser(ME).readQueue()).queue).toHaveLength(1)
    await localStore.remove(ME)
    expect((await localStore.forUser(ME).readQueue()).queue).toEqual([])
  })
})

describe('local copy: upgrade from version 1 (before the queue)', () => {
  it('keeps the saved data and adds the queue', async () => {
    const old = new Dexie(localDbName(ME))
    old.version(1).stores({
      meta: 'key',
      categories: 'id',
      lists: 'id',
      items: 'id, listId',
      products: 'id',
      templates: 'id',
    })
    await old.table('meta').put({ key: 'session', value: SESSION })
    old.close()

    const store = localStore.forUser(ME)
    expect(await store.readSession()).toEqual(SESSION)
    await store.enqueue(
      { kind: 'item.remove', id: OTHER_LIST, listId: LIST_ID },
      T,
    )
    expect((await store.readQueue()).queue).toHaveLength(1)
  })
})

describe('local copy: calendars', () => {
  const calendars = {
    calendars: [
      calendar({ id: OTHER_LIST, name: 'Lavoro', position: 1 }),
      calendar(),
    ],
    events: [weeklyEvent()],
    exceptions: [CANCELLED],
    statuses: [status('2027-01-04', true)],
    wasteTypes: [],
    fields: [],
    sections: [],
    sectionItems: [],
  }

  it('is empty before the first save, then gives back everything', async () => {
    const store = localStore.forUser(ME)
    expect(await store.readCalendars()).toBeNull()

    await store.saveCalendars(calendars)
    expect(await store.readCalendars()).toEqual({
      ...calendars,
      calendars: [calendars.calendars[1], calendars.calendars[0]],
    })
  })

  it('keeps the answer of a "done" sent from the queue', async () => {
    const store = localStore.forUser(ME)
    await store.saveCalendars(calendars)
    const entry = await store.enqueue(
      {
        kind: 'occurrence.done',
        id: OTHER,
        householdId: SESSION.household.household.id,
        eventId: weeklyEvent().id,
        occurrenceKey: '2027-01-11',
        done: true,
      },
      T,
    )
    const answer = status('2027-01-11', true, { updatedAt: LATER })
    await store.finish(entry.seq, {
      table: 'statuses',
      kind: 'upsert',
      row: answer,
    })
    expect((await store.readCalendars())?.statuses).toEqual([
      calendars.statuses[0],
      answer,
    ])
  })

  it('counts as not saved when a row cannot be read', async () => {
    const store = localStore.forUser(ME)
    await store.saveCalendars(calendars)
    await writeRaw(ME, 'events', { id: OTHER, title: 'Senza orario' })
    expect(await store.readCalendars()).toBeNull()
  })

  it('reads events saved before the event color (they follow the calendar)', async () => {
    const store = localStore.forUser(ME)
    await store.saveCalendars(calendars)
    const { color: _color, ...withoutColor } = weeklyEvent()
    await writeRaw(ME, 'events', withoutColor)
    expect((await store.readCalendars())?.events).toEqual([weeklyEvent()])
  })

  it('keeps the waste types, in order', async () => {
    const store = localStore.forUser(ME)
    const types = [
      wasteType({ id: OTHER, name: 'Carta', position: 1 }),
      wasteType(),
    ]
    await store.saveCalendars({ ...calendars, wasteTypes: types })
    expect((await store.readCalendars())?.wasteTypes).toEqual([
      types[1],
      types[0],
    ])
  })

  it('reads rows saved before the Differenziata as ordinary ones', async () => {
    const store = localStore.forUser(ME)
    await store.saveCalendars(calendars)
    const { rdates: _r, wasteTypeId: _w, ...oldEvent } = weeklyEvent()
    const { kind: _k, ...oldCalendar } = calendar()
    await writeRaw(ME, 'events', oldEvent)
    await writeRaw(ME, 'calendars', oldCalendar)
    const read = await store.readCalendars()
    expect(read?.events).toEqual([weeklyEvent()])
    expect(read?.calendars.find((c) => c.id === calendar().id)?.kind).toBe(
      'standard',
    )
  })

  it('keeps fields, sections and their items, in order', async () => {
    const store = localStore.forUser(ME)
    const fields = [
      field({ id: OTHER, key: 'ditta', label: 'Ditta', position: 1 }),
      field(),
    ]
    const sections = [
      section({ id: OTHER, title: 'Da comprare', type: 'list', position: 1 }),
      section(),
    ]
    const items = [
      sectionItem(OTHER, 'Cambio di residenza', { position: 1 }),
      sectionItem(OTHER_LIST, 'Prenotare la ditta', { checked: true }),
    ]
    await store.saveCalendars({
      ...calendars,
      events: [weeklyEvent(), project()],
      fields,
      sections,
      sectionItems: items,
    })
    const read = await store.readCalendars()
    expect(read?.fields).toEqual([fields[1], fields[0]])
    expect(read?.sections).toEqual([sections[1], sections[0]])
    expect(read?.sectionItems).toEqual([items[1], items[0]])
    expect(read?.events).toEqual([weeklyEvent(), project()])
  })

  it('keeps a project without a calendar', async () => {
    const store = localStore.forUser(ME)
    const loose = project({ calendarId: null })
    await store.saveCalendars({ ...calendars, events: [weeklyEvent(), loose] })
    expect((await store.readCalendars())?.events).toEqual([
      weeklyEvent(),
      loose,
    ])
  })

  it('the shopping copy keeps the fields too', async () => {
    const store = localStore.forUser(ME)
    const listField = field({ calendarId: null, listId: LIST_ID })
    await store.saveShopping({ ...snapshot, fields: [listField] })
    expect((await store.readShopping())?.fields).toEqual([listField])
  })

  it('reads rows saved before Fase 5 with empty fields and no project', async () => {
    const store = localStore.forUser(ME)
    await store.saveCalendars(calendars)
    const {
      isProject: _p,
      customFields: _c,
      templateId: _t,
      ...oldEvent
    } = weeklyEvent()
    const { templateId: _ct, ...oldCalendar } = calendar()
    await writeRaw(ME, 'events', oldEvent)
    await writeRaw(ME, 'calendars', oldCalendar)
    const read = await store.readCalendars()
    expect(read?.events).toEqual([weeklyEvent()])
    expect(read?.calendars).toContainEqual(calendar())
  })

  it('keeps the calendar filter', async () => {
    const store = localStore.forUser(ME)
    expect(await store.readHiddenCalendars()).toBeNull()
    await store.saveHiddenCalendars([OTHER_LIST])
    expect(await store.readHiddenCalendars()).toEqual([OTHER_LIST])
  })
})

describe('local copy: upgrade from version 2 (before the calendars)', () => {
  it('keeps the queue and the lists, and adds the calendars', async () => {
    const old = new Dexie(localDbName(ME))
    old.version(1).stores({
      meta: 'key',
      categories: 'id',
      lists: 'id',
      items: 'id, listId',
      products: 'id',
      templates: 'id',
    })
    old.version(2).stores({ outbox: '++seq' })
    await old.table('outbox').add({
      operation: { kind: 'item.remove', id: OTHER_LIST, listId: LIST_ID },
      queuedAt: T,
      attempts: 0,
    })
    old.close()

    const store = localStore.forUser(ME)
    expect((await store.readQueue()).queue).toHaveLength(1)
    await store.saveCalendars({
      calendars: [calendar()],
      events: [],
      exceptions: [],
      statuses: [],
      wasteTypes: [],
      fields: [],
      sections: [],
      sectionItems: [],
    })
    expect((await store.readCalendars())?.calendars).toEqual([calendar()])
  })
})

describe('local copy: expenses (version 6)', () => {
  const food = {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    name: 'Alimentari',
    icon: '🛒',
    color: '#16a34a',
    position: 0,
    updatedAt: T,
  }
  function expense(id: string, spentOn: string, createdAt: string) {
    return {
      id,
      spentOn,
      amountCents: 1250,
      categoryId: food.id,
      paidBy: ME,
      note: null,
      createdBy: ME,
      createdAt,
      updatedAt: createdAt,
    }
  }
  const older = expense(
    'd1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d1',
    '2027-03-01',
    EARLIER,
  )
  const newer = expense(
    'd2d2d2d2-d2d2-4d2d-8d2d-d2d2d2d2d2d2',
    '2027-03-02',
    EARLIER,
  )
  const budget = {
    id: 'e1e1e1e1-e1e1-4e1e-8e1e-e1e1e1e1e1e1',
    categoryId: food.id,
    validFrom: '2027-01-01',
    amountCents: 40000,
    updatedAt: T,
  }

  it('is empty until saved, then gives back what was saved, newest day first', async () => {
    const store = localStore.forUser(ME)
    expect(await store.readExpenses()).toBeNull()
    await store.saveExpenses({
      expenseCategories: [food],
      expenses: [older, newer],
      expenseBudgets: [budget],
    })
    expect(await store.readExpenses()).toEqual({
      expenseCategories: [food],
      expenses: [newer, older],
      expenseBudgets: [budget],
    })
  })

  it('applies changes: newer wins, deletions remove', async () => {
    const store = localStore.forUser(ME)
    await store.saveExpenses({
      expenseCategories: [food],
      expenses: [older],
      expenseBudgets: [],
    })
    const changed = { ...older, amountCents: 999, updatedAt: LATER }
    await store.applyExpenseChange({
      table: 'expenses',
      kind: 'upsert',
      row: changed,
    })
    // An older version arriving later does not replace it
    await store.applyExpenseChange({
      table: 'expenses',
      kind: 'upsert',
      row: older,
    })
    expect((await store.readExpenses())?.expenses).toEqual([changed])
    await store.applyExpenseChange({
      table: 'expenses',
      kind: 'delete',
      id: older.id,
    })
    expect((await store.readExpenses())?.expenses).toEqual([])
  })

  it('a row that does not match counts as "not saved yet"', async () => {
    const store = localStore.forUser(ME)
    await store.saveExpenses({
      expenseCategories: [food],
      expenses: [older],
      expenseBudgets: [],
    })
    await writeRaw(ME, 'expenses', { ...newer, amountCents: 'tanti' })
    expect(await store.readExpenses()).toBeNull()
  })

  it('an upgrade from version 5 keeps the calendars and adds the expenses', async () => {
    const old = new Dexie(localDbName(ME))
    old.version(1).stores({
      meta: 'key',
      categories: 'id',
      lists: 'id',
      items: 'id, listId',
      products: 'id',
      templates: 'id',
    })
    old.version(2).stores({ outbox: '++seq' })
    old
      .version(3)
      .stores({
        calendars: 'id',
        events: 'id',
        exceptions: 'id',
        statuses: 'id',
      })
    old.version(4).stores({ wasteTypes: 'id' })
    old.version(5).stores({ fields: 'id', sections: 'id', sectionItems: 'id' })
    await old.open()
    await old.table('calendars').put(calendar())
    old.close()

    const store = localStore.forUser(ME)
    await store.saveExpenses({
      expenseCategories: [food],
      expenses: [],
      expenseBudgets: [],
    })
    expect((await store.readExpenses())?.expenseCategories).toEqual([food])
    const db = new Dexie(localDbName(ME))
    await db.open()
    expect(await db.table('calendars').count()).toBe(1)
    db.close()
  })
})
