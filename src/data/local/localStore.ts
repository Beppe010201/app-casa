// Local copy on the device (IndexedDB, through Dexie): what the app last read
// from the server, so it opens and shows the shopping lists and the calendars
// without a connection. Like the retentive memory of a PLC: it survives a restart, but
// the server stays the reference and overwrites it at every read.
//
// - One database per user ("casa-locale-<user id>"); signing out deletes it,
//   and opening the app with an account deletes the ones of other accounts.
// - Only data the app already shows: no keys, no passwords, no tokens.
// - Everything read back is checked with Zod (localSchemas.ts). Something
//   that does not match counts as "not saved yet": the app reads the server.

import Dexie, { type Table } from 'dexie'
import { applyRowChange, mergeSnapshot } from '@/lib/shopping/sync.ts'
import type { z } from '@/lib/zod.ts'
import type { ExpenseChange } from '../expensesRealtime.ts'
import type { SyncedChange } from '../sync/sendOperation.ts'
import type {
  Calendar,
  CalendarEvent,
  EventException,
  Expense,
  ExpenseBudget,
  ExpenseCategory,
  FieldDefinition,
  HouseholdWithMembers,
  ListItem,
  OccurrenceStatus,
  ListTemplate,
  Product,
  Profile,
  ProjectSection,
  SectionItem,
  ShoppingCategory,
  ShoppingList,
  WasteType,
} from '../types.ts'
import {
  localCalendarSchema,
  localCategorySchema,
  localEventSchema,
  localExceptionSchema,
  localExpenseBudgetSchema,
  localExpenseCategorySchema,
  localExpenseSchema,
  localFieldSchema,
  localHiddenSchema,
  localSectionItemSchema,
  localSectionSchema,
  localStatusSchema,
  localItemSchema,
  localListSchema,
  localProductSchema,
  localSessionSchema,
  localTemplateSchema,
  localWasteTypeSchema,
  parseAll,
} from './localSchemas.ts'
import {
  queuedOperationSchema,
  type PendingOperation,
  type QueuedOperation,
} from '../sync/operations.ts'

const NAME_PREFIX = 'casa-locale-'

/** Key-value records: what has been saved at least once, and the session. */
interface MetaRecord {
  key: string
  value: unknown
}

const SESSION_KEY = 'session'
const SHOPPING_KEY = 'shopping'
const TEMPLATES_KEY = 'templates'
const CALENDARS_KEY = 'calendars'
/** Calendars hidden by the filter (an account preference, kept here too). */
const HIDDEN_KEY = 'hiddenCalendars'
const EXPENSES_KEY = 'expenses'
/** Marker "items of this list saved": items:<list id>. */
const ITEMS_PREFIX = 'items:'

class LocalDb extends Dexie {
  meta!: Table<MetaRecord, string>
  categories!: Table<ShoppingCategory, string>
  lists!: Table<ShoppingList, string>
  items!: Table<ListItem, string>
  products!: Table<Product, string>
  templates!: Table<ListTemplate, string>
  calendars!: Table<Calendar, string>
  events!: Table<CalendarEvent, string>
  exceptions!: Table<EventException, string>
  statuses!: Table<OccurrenceStatus, string>
  wasteTypes!: Table<WasteType, string>
  /** Custom fields of calendars and lists (both sections save all of them). */
  fields!: Table<FieldDefinition, string>
  sections!: Table<ProjectSection, string>
  sectionItems!: Table<SectionItem, string>
  expenseCategories!: Table<ExpenseCategory, string>
  expenses!: Table<Expense, string>
  expenseBudgets!: Table<ExpenseBudget, string>
  /** Changes waiting for the server, in order (seq given by the database). */
  outbox!: Table<QueuedOperation, number, Omit<QueuedOperation, 'seq'>>

  constructor(name: string) {
    super(name)
    // Never change a published version: add a new one (Dexie upgrades by itself)
    this.version(1).stores({
      meta: 'key',
      categories: 'id',
      lists: 'id',
      items: 'id, listId',
      products: 'id',
      templates: 'id',
    })
    this.version(2).stores({ outbox: '++seq' })
    this.version(3).stores({
      calendars: 'id',
      events: 'id',
      exceptions: 'id',
      statuses: 'id',
    })
    this.version(4).stores({ wasteTypes: 'id' })
    this.version(5).stores({ fields: 'id', sections: 'id', sectionItems: 'id' })
    this.version(6).stores({
      expenseCategories: 'id',
      expenses: 'id',
      expenseBudgets: 'id',
    })
  }
}

export interface LocalSession {
  profile: Profile
  household: HouseholdWithMembers | null
}

export interface ShoppingSnapshot {
  categories: ShoppingCategory[]
  lists: ShoppingList[]
  products: Product[]
  /** All custom fields (the Spesa uses those of the lists). */
  fields: FieldDefinition[]
}

/** What the Calendars and Differenziata sections need, as last read. */
export interface CalendarSnapshot {
  calendars: Calendar[]
  events: CalendarEvent[]
  exceptions: EventException[]
  statuses: OccurrenceStatus[]
  wasteTypes: WasteType[]
  fields: FieldDefinition[]
  sections: ProjectSection[]
  sectionItems: SectionItem[]
}

/** What the Spese section needs, as last read (read only without a connection). */
export interface ExpenseSnapshot {
  expenseCategories: ExpenseCategory[]
  expenses: Expense[]
  expenseBudgets: ExpenseBudget[]
}

export function localDbName(userId: string): string {
  return NAME_PREFIX + userId
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** Same order as the server reads (repositories). */
const ORDER = {
  categories: (a: ShoppingCategory, b: ShoppingCategory) =>
    a.position - b.position || byText(a.name, b.name),
  lists: (a: ShoppingList, b: ShoppingList) =>
    a.position - b.position || byText(a.createdAt, b.createdAt),
  items: (a: ListItem, b: ListItem) =>
    byText(a.createdAt, b.createdAt) || byText(a.id, b.id),
  products: (a: Product, b: Product) =>
    b.useCount - a.useCount || byText(a.name, b.name),
  templates: (a: ListTemplate, b: ListTemplate) => byText(a.name, b.name),
  calendars: (a: Calendar, b: Calendar) =>
    a.position - b.position || byText(a.name, b.name),
  wasteTypes: (a: WasteType, b: WasteType) =>
    a.position - b.position || byText(a.name, b.name),
  byPosition: (
    a: { position: number; id: string },
    b: { position: number; id: string },
  ) => a.position - b.position || byText(a.id, b.id),
  byId: (a: { id: string }, b: { id: string }) => byText(a.id, b.id),
  /** Same order as the server: newest day first, then last written first. */
  expenses: (a: Expense, b: Expense) =>
    byText(b.spentOn, a.spentOn) || byText(b.createdAt, a.createdAt),
}

function checked<T>(
  schema: z.ZodType<T>,
  rows: unknown[],
  order: (a: T, b: T) => number,
): T[] | null {
  return parseAll(schema, rows)?.sort(order) ?? null
}

async function isSaved(db: LocalDb, key: string): Promise<boolean> {
  return (await db.meta.get(key)) !== undefined
}

/** Replaces a table with a fresh read, keeping rows changed after it started. */
async function replaceRows<R extends { id: string; updatedAt: string }>(
  table: Table<R, string>,
  loaded: readonly R[],
): Promise<void> {
  const merged = mergeSnapshot(await table.toArray(), loaded)
  await table.clear()
  await table.bulkPut(merged)
}

/** Lists whose items are kept: the ones that exist and are not archived. */
async function dropItemsOfHiddenLists(db: LocalDb): Promise<void> {
  const shown = new Set(
    (await db.lists.toArray())
      .filter((list) => !list.archived)
      .map((list) => list.id),
  )
  await db.items.filter((item) => !shown.has(item.listId)).delete()
  await db.meta
    .where('key')
    .startsWith(ITEMS_PREFIX)
    .filter((record) => !shown.has(record.key.slice(ITEMS_PREFIX.length)))
    .delete()
}

function storeFor(userId: string, db: LocalDb) {
  const allTables = [
    db.meta,
    db.categories,
    db.lists,
    db.items,
    db.products,
    db.templates,
    db.outbox,
    db.calendars,
    db.events,
    db.exceptions,
    db.statuses,
    db.wasteTypes,
    db.fields,
    db.sections,
    db.sectionItems,
    db.expenseCategories,
    db.expenses,
    db.expenseBudgets,
  ]

  /** Custom fields; copies saved before Fase 5 have none. */
  async function readFields(): Promise<FieldDefinition[] | null> {
    return checked(
      localFieldSchema,
      await db.fields.toArray(),
      ORDER.byPosition,
    )
  }

  /** Applies a change unless the stored row is newer (inside a transaction). */
  async function putChange(
    change: SyncedChange | ExpenseChange,
  ): Promise<void> {
    const table = db[change.table] as Table<
      { id: string; updatedAt: string },
      string
    >
    const id = change.kind === 'delete' ? change.id : change.row.id
    const stored = await table.get(id)
    const [next] = applyRowChange(stored ? [stored] : [], change)
    if (next === undefined) await table.delete(id)
    else if (next !== stored) await table.put(next)
    if (change.table === 'lists') await dropItemsOfHiddenLists(db)
  }

  return {
    /** Profile and house of the last start, if they belong to this user. */
    async readSession(): Promise<LocalSession | null> {
      const record = await db.meta.get(SESSION_KEY)
      const parsed = localSessionSchema.safeParse(record?.value)
      if (!parsed.success || parsed.data.profile.userId !== userId) return null
      return parsed.data
    },

    async saveSession(session: LocalSession): Promise<void> {
      await db.meta.put({ key: SESSION_KEY, value: session })
    },

    /** Categories, lists and products, or null if never saved (or unreadable). */
    async readShopping(): Promise<ShoppingSnapshot | null> {
      return db.transaction('r', allTables, async () => {
        if (!(await isSaved(db, SHOPPING_KEY))) return null
        const categories = checked(
          localCategorySchema,
          await db.categories.toArray(),
          ORDER.categories,
        )
        const lists = checked(
          localListSchema,
          await db.lists.toArray(),
          ORDER.lists,
        )
        const products = checked(
          localProductSchema,
          await db.products.toArray(),
          ORDER.products,
        )
        const fields = await readFields()
        if (!categories || !lists || !products || !fields) return null
        return { categories, lists, products, fields }
      })
    },

    /** A fresh read from the server: replaces the saved one. */
    async saveShopping(snapshot: ShoppingSnapshot): Promise<void> {
      await db.transaction('rw', allTables, async () => {
        await replaceRows(db.categories, snapshot.categories)
        await replaceRows(db.lists, snapshot.lists)
        await replaceRows(db.products, snapshot.products)
        await replaceRows(db.fields, snapshot.fields)
        await dropItemsOfHiddenLists(db)
        await db.meta.put({ key: SHOPPING_KEY, value: true })
      })
    },

    /** Items of one list, or null if never saved (or unreadable). */
    async readItems(listId: string): Promise<ListItem[] | null> {
      return db.transaction('r', allTables, async () => {
        if (!(await isSaved(db, ITEMS_PREFIX + listId))) return null
        return checked(
          localItemSchema,
          await db.items.where('listId').equals(listId).toArray(),
          ORDER.items,
        )
      })
    },

    /** A fresh read of one list's items: replaces the saved ones. */
    async saveItems(listId: string, items: readonly ListItem[]): Promise<void> {
      await db.transaction('rw', allTables, async () => {
        const collection = db.items.where('listId').equals(listId)
        const merged = mergeSnapshot(await collection.toArray(), items)
        await collection.delete()
        await db.items.bulkPut(merged)
        await db.meta.put({ key: ITEMS_PREFIX + listId, value: true })
      })
    },

    /**
     * A change from realtime or from our own save. Same rule as the screen:
     * an older version never replaces a newer one.
     */
    async applyChange(change: SyncedChange): Promise<void> {
      await db.transaction('rw', allTables, () => putChange(change))
    },

    /** Calendars, events, exceptions and "done", or null if never saved. */
    async readCalendars(): Promise<CalendarSnapshot | null> {
      return db.transaction('r', allTables, async () => {
        if (!(await isSaved(db, CALENDARS_KEY))) return null
        const calendars = checked(
          localCalendarSchema,
          await db.calendars.toArray(),
          ORDER.calendars,
        )
        const events = checked(
          localEventSchema,
          await db.events.toArray(),
          ORDER.byId,
        )
        const exceptions = checked(
          localExceptionSchema,
          await db.exceptions.toArray(),
          ORDER.byId,
        )
        const statuses = checked(
          localStatusSchema,
          await db.statuses.toArray(),
          ORDER.byId,
        )
        // Copies saved before the Differenziata have no types yet: none
        const wasteTypes = checked(
          localWasteTypeSchema,
          await db.wasteTypes.toArray(),
          ORDER.wasteTypes,
        )
        // Copies saved before Fase 5 have no fields, sections, items: none
        const fields = await readFields()
        const sections = checked(
          localSectionSchema,
          await db.sections.toArray(),
          ORDER.byPosition,
        )
        const sectionItems = checked(
          localSectionItemSchema,
          await db.sectionItems.toArray(),
          ORDER.byPosition,
        )
        if (
          !calendars ||
          !events ||
          !exceptions ||
          !statuses ||
          !wasteTypes ||
          !fields ||
          !sections ||
          !sectionItems
        )
          return null
        return {
          calendars,
          events,
          exceptions,
          statuses,
          wasteTypes,
          fields,
          sections,
          sectionItems,
        }
      })
    },

    /** A fresh read from the server: replaces the saved one. */
    async saveCalendars(snapshot: CalendarSnapshot): Promise<void> {
      await db.transaction('rw', allTables, async () => {
        await replaceRows(db.calendars, snapshot.calendars)
        await replaceRows(db.events, snapshot.events)
        await replaceRows(db.exceptions, snapshot.exceptions)
        await replaceRows(db.statuses, snapshot.statuses)
        await replaceRows(db.wasteTypes, snapshot.wasteTypes)
        await replaceRows(db.fields, snapshot.fields)
        await replaceRows(db.sections, snapshot.sections)
        await replaceRows(db.sectionItems, snapshot.sectionItems)
        await db.meta.put({ key: CALENDARS_KEY, value: true })
      })
    },

    /** Categories, expenses and budgets, or null if never saved. */
    async readExpenses(): Promise<ExpenseSnapshot | null> {
      return db.transaction('r', allTables, async () => {
        if (!(await isSaved(db, EXPENSES_KEY))) return null
        const expenseCategories = checked(
          localExpenseCategorySchema,
          await db.expenseCategories.toArray(),
          ORDER.categories,
        )
        const expenses = checked(
          localExpenseSchema,
          await db.expenses.toArray(),
          ORDER.expenses,
        )
        const expenseBudgets = checked(
          localExpenseBudgetSchema,
          await db.expenseBudgets.toArray(),
          ORDER.byId,
        )
        if (!expenseCategories || !expenses || !expenseBudgets) return null
        return { expenseCategories, expenses, expenseBudgets }
      })
    },

    /** A fresh read from the server: replaces the saved one. */
    async saveExpenses(snapshot: ExpenseSnapshot): Promise<void> {
      await db.transaction('rw', allTables, async () => {
        await replaceRows(db.expenseCategories, snapshot.expenseCategories)
        await replaceRows(db.expenses, snapshot.expenses)
        await replaceRows(db.expenseBudgets, snapshot.expenseBudgets)
        await db.meta.put({ key: EXPENSES_KEY, value: true })
      })
    },

    /** A change of the expenses (realtime or our own save). */
    async applyExpenseChange(change: ExpenseChange): Promise<void> {
      await db.transaction('rw', allTables, () => putChange(change))
    },

    /** The calendar filter, or null if never saved (or unreadable). */
    async readHiddenCalendars(): Promise<string[] | null> {
      const record = await db.meta.get(HIDDEN_KEY)
      const parsed = localHiddenSchema.safeParse(record?.value)
      return parsed.success ? parsed.data : null
    },

    async saveHiddenCalendars(hidden: readonly string[]): Promise<void> {
      await db.meta.put({ key: HIDDEN_KEY, value: [...hidden] })
    },

    /** Templates, or null if never saved (or unreadable). */
    async readTemplates(): Promise<ListTemplate[] | null> {
      return db.transaction('r', allTables, async () => {
        if (!(await isSaved(db, TEMPLATES_KEY))) return null
        return checked(
          localTemplateSchema,
          await db.templates.toArray(),
          ORDER.templates,
        )
      })
    },

    async saveTemplates(templates: readonly ListTemplate[]): Promise<void> {
      await db.transaction('rw', allTables, async () => {
        await db.templates.clear()
        await db.templates.bulkPut([...templates])
        await db.meta.put({ key: TEMPLATES_KEY, value: true })
      })
    },

    /** Puts a change at the end of the queue. */
    async enqueue(
      operation: PendingOperation,
      queuedAt: string,
    ): Promise<QueuedOperation> {
      const record = { operation, queuedAt, attempts: 0 }
      const seq = await db.outbox.add(record)
      return { seq, ...record }
    },

    /**
     * The queue in order. Records that cannot be read (written by another app
     * version) cannot be sent: they are removed and counted.
     */
    async readQueue(): Promise<{
      queue: QueuedOperation[]
      unreadable: number
    }> {
      return db.transaction('rw', allTables, async () => {
        const queue: QueuedOperation[] = []
        const bad: number[] = []
        for (const record of await db.outbox.orderBy('seq').toArray()) {
          const parsed = queuedOperationSchema.safeParse(record)
          if (parsed.success) queue.push(parsed.data)
          else bad.push(record.seq)
        }
        await db.outbox.bulkDelete(bad)
        return { queue, unreadable: bad.length }
      })
    },

    /** The server has it (change: its answer) or it was discarded. */
    async finish(seq: number, change: SyncedChange | null): Promise<void> {
      await db.transaction('rw', allTables, async () => {
        await db.outbox.delete(seq)
        if (change) await putChange(change)
      })
    },

    /** How many changes are waiting (for "Esci"). */
    async queueSize(): Promise<number> {
      return db.outbox.count()
    },

    /** One more failed send. */
    async countAttempt(seq: number): Promise<void> {
      await db.outbox
        .where('seq')
        .equals(seq)
        .modify((record) => {
          record.attempts += 1
        })
    },
  }
}

export type LocalStore = ReturnType<typeof storeFor>

let current: { userId: string; db: LocalDb; store: LocalStore } | null = null

/** The local copy of this user (opened on first use). */
function forUser(userId: string): LocalStore {
  if (current?.userId !== userId) {
    current?.db.close()
    const db = new LocalDb(localDbName(userId))
    current = { userId, db, store: storeFor(userId, db) }
  }
  return current.store
}

/** Deletes the local copy of this user (at sign-out). */
async function remove(userId: string): Promise<void> {
  if (current?.userId === userId) {
    current.db.close()
    current = null
  }
  await Dexie.delete(localDbName(userId))
}

/**
 * At start, with an account: deletes the copies of other accounts (left by
 * a sign-out that could not finish) and asks the browser to keep this one
 * (without it, iPhone may delete it after some days of non-use).
 */
async function prepare(userId: string): Promise<void> {
  const names = await Dexie.getDatabaseNames()
  await Promise.all(
    names
      .filter(
        (name) => name.startsWith(NAME_PREFIX) && name !== localDbName(userId),
      )
      .map((name) => Dexie.delete(name)),
  )
  const storage = (globalThis.navigator as Navigator | undefined)?.storage
  if (typeof storage?.persist === 'function') {
    await storage.persist().catch(() => false)
  }
}

export const localStore = { forUser, remove, prepare }
