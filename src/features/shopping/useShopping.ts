import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react'
import { categoriesRepo } from '@/data/categoriesRepo.ts'
import { DataError } from '@/data/errors.ts'
import { fieldDefinitionsRepo } from '@/data/fieldDefinitionsRepo.ts'
import { listItemsRepo } from '@/data/listItemsRepo.ts'
import { listsRepo } from '@/data/listsRepo.ts'
import { localStore, type LocalStore } from '@/data/local/localStore.ts'
import { productsRepo } from '@/data/productsRepo.ts'
import {
  shoppingRealtime,
  type ShoppingChange,
} from '@/data/shoppingRealtime.ts'
import type { PendingOperation } from '@/data/sync/operations.ts'
import { itemsWithPending, listsWithPending } from '@/data/sync/pending.ts'
import { isShoppingChange } from '@/data/sync/sendOperation.ts'
import {
  createSyncEngine,
  type Discarded,
  type SyncStatus,
} from '@/data/sync/syncEngine.ts'
import type { ListItem, ShoppingList } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { createShoppingActions } from './shoppingActions.ts'
import {
  initialShoppingState,
  shoppingReducer,
  type ShoppingState,
} from './shoppingState.ts'

const IDLE: SyncStatus = { pending: [], sending: false, retrying: false }

const ignore = () => undefined

function isNetworkError(error: unknown) {
  return error instanceof DataError && error.code === 'network'
}

/** Items of the lists in use, kept on the device for offline use. */
async function keepItemsOnDevice(local: LocalStore, lists: ShoppingList[]) {
  const ids = lists.filter((list) => !list.archived).map((list) => list.id)
  const items = await listItemsRepo.listByLists(ids)
  const byList = new Map<string, ListItem[]>(ids.map((id) => [id, []]))
  for (const item of items) byList.get(item.listId)?.push(item)
  for (const [listId, rows] of byList) await local.saveItems(listId, rows)
}

/**
 * Data of the Shopping section: categories, lists and product catalog of the
 * house, items of the open list.
 *
 * - Read first from the copy on the device (opens without a connection),
 *   then from the server, at start, after every reconnection of realtime and
 *   on request; kept up to date by realtime events in between. What arrives
 *   is saved on the device too.
 * - Changes to lists and items go through the queue (actions): the screen
 *   shows the server data with the queued changes on top.
 */
export function useShopping(
  userId: string,
  householdId: string,
  openListId: string | null,
) {
  const [state, dispatch] = useReducer(shoppingReducer, initialShoppingState)
  const [version, setVersion] = useState(0)
  const [sync, setSync] = useState<SyncStatus>(IDLE)
  const [discarded, setDiscarded] = useState<Discarded[]>([])
  const local = useMemo(() => localStore.forUser(userId), [userId])
  // What is already on screen: the device copy is read only before that
  const shown = useRef({ shopping: false, itemsOf: null as string | null })
  const pending = useRef(sync.pending)
  useEffect(() => {
    pending.current = sync.pending
  }, [sync.pending])

  const reload = useCallback(() => setVersion((value) => value + 1), [])

  /** Shows the answer of a save at once, without waiting for the event. */
  const apply = useCallback(
    (change: ShoppingChange) => {
      dispatch({ type: 'change', change })
      void local.applyChange(change).catch(ignore)
    },
    [local],
  )

  // The queue: sends what was left last time, then every new change
  const engine = useMemo(
    () =>
      createSyncEngine(userId, local, {
        // One queue for the app: answers about calendars are only saved on
        // the device (by the engine), not shown here
        onSynced: (change) => {
          if (isShoppingChange(change)) dispatch({ type: 'change', change })
        },
        onDiscarded: (entry) => setDiscarded((list) => [...list, entry]),
        onStatus: setSync,
      }),
    [userId, local],
  )
  useEffect(() => {
    void engine.start()
    return () => engine.stop()
  }, [engine])

  const actions = useMemo(
    () =>
      createShoppingActions(householdId, (operation: PendingOperation) =>
        engine.enqueue(operation),
      ),
    [householdId, engine],
  )

  useEffect(
    () =>
      shoppingRealtime.subscribe(householdId, {
        onChange: (change) => {
          dispatch({ type: 'change', change })
          void local.applyChange(change).catch(ignore)
        },
        onStatus: (status) => {
          dispatch({ type: 'realtime', status })
          // Events missed while disconnected are not sent again: read again,
          // and send what waited in the queue
          if (status === 'live') {
            reload()
            engine.flush()
          }
        },
      }),
    [householdId, local, reload, engine],
  )

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!shown.current.shopping) {
        const saved = await local.readShopping().catch(() => null)
        if (cancelled) return
        if (saved) {
          shown.current.shopping = true
          dispatch({ type: 'loaded', ...saved })
        }
      }
      let fresh
      try {
        const [categories, lists, products, fields] = await Promise.all([
          categoriesRepo.listAll(householdId),
          listsRepo.listAll(householdId),
          productsRepo.listAll(householdId),
          fieldDefinitionsRepo.listAll(householdId),
        ])
        fresh = { categories, lists, products, fields }
      } catch (error) {
        if (cancelled) return
        // Without a connection the copy on the device stays, without errors
        if (!(shown.current.shopping && isNetworkError(error))) {
          dispatch({ type: 'loadFailed', message: errorMessage(error) })
        }
        return
      }
      if (cancelled) return
      shown.current.shopping = true
      dispatch({ type: 'loaded', ...fresh })
      // Copy on the device: if it fails, the app simply needs the connection
      try {
        await local.saveShopping(fresh)
        await keepItemsOnDevice(local, fresh.lists)
      } catch {
        // Nothing to show: the next read tries again
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [householdId, local, version])

  useEffect(() => {
    if (openListId === null) return
    const listId = openListId
    let cancelled = false
    async function load() {
      let onScreen = shown.current.itemsOf === listId
      if (!onScreen) {
        const saved = await local.readItems(listId).catch(() => null)
        if (cancelled) return
        if (saved) {
          onScreen = true
          shown.current.itemsOf = listId
          dispatch({ type: 'itemsLoaded', listId, items: saved })
        }
      }
      try {
        const items = await listItemsRepo.listByList(listId)
        if (cancelled) return
        shown.current.itemsOf = listId
        dispatch({ type: 'itemsLoaded', listId, items })
        await local.saveItems(listId, items).catch(ignore)
      } catch (error) {
        if (cancelled || (onScreen && isNetworkError(error))) return
        // A list created without a connection: nothing on the server yet
        const createdHere = pending.current.some(
          ({ operation }) =>
            operation.kind === 'list.create' && operation.list.id === listId,
        )
        if (createdHere && isNetworkError(error)) {
          dispatch({ type: 'itemsLoaded', listId, items: [] })
        } else {
          dispatch({ type: 'loadFailed', message: errorMessage(error) })
        }
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [openListId, local, version])

  // On screen: the server data with the queued changes on top
  const view = useMemo<ShoppingState>(
    () => ({
      ...state,
      lists: state.lists && listsWithPending(state.lists, sync.pending),
      items: state.items && {
        listId: state.items.listId,
        rows: itemsWithPending(
          state.items.rows,
          sync.pending,
          state.items.listId,
          userId,
        ),
      },
    }),
    [state, sync.pending, userId],
  )

  const dismissDiscarded = useCallback(() => setDiscarded([]), [])

  return {
    state: view,
    apply,
    reload,
    actions,
    sync,
    discarded,
    dismissDiscarded,
  }
}
