// Local copy on the device (IndexedDB, through Dexie): what the app last read
// from the server, so it opens and shows the shopping lists without a
// connection. Like the retentive memory of a PLC: it survives a restart, but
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
import type { ShoppingChange } from '../shoppingRealtime.ts'
import type {
  HouseholdWithMembers,
  ListItem,
  ListTemplate,
  Product,
  Profile,
  ShoppingCategory,
  ShoppingList,
} from '../types.ts'
import {
  localCategorySchema,
  localItemSchema,
  localListSchema,
  localProductSchema,
  localSessionSchema,
  localTemplateSchema,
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
/** Marker "items of this list saved": items:<list id>. */
const ITEMS_PREFIX = 'items:'

class LocalDb extends Dexie {
  meta!: Table<MetaRecord, string>
  categories!: Table<ShoppingCategory, string>
  lists!: Table<ShoppingList, string>
  items!: Table<ListItem, string>
  products!: Table<Product, string>
  templates!: Table<ListTemplate, string>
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
async function replaceRows<R extends ShoppingCategory | ShoppingList | Product>(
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
  ]

  /** Applies a change unless the stored row is newer (inside a transaction). */
  async function putChange(change: ShoppingChange): Promise<void> {
    const table = db[change.table] as Table<
      ShoppingCategory | ShoppingList | ListItem | Product,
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
        if (!categories || !lists || !products) return null
        return { categories, lists, products }
      })
    },

    /** A fresh read from the server: replaces the saved one. */
    async saveShopping(snapshot: ShoppingSnapshot): Promise<void> {
      await db.transaction('rw', allTables, async () => {
        await replaceRows(db.categories, snapshot.categories)
        await replaceRows(db.lists, snapshot.lists)
        await replaceRows(db.products, snapshot.products)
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
    async applyChange(change: ShoppingChange): Promise<void> {
      await db.transaction('rw', allTables, () => putChange(change))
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
    async finish(seq: number, change: ShoppingChange | null): Promise<void> {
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
