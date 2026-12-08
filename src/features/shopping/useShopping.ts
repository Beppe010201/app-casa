import { useCallback, useEffect, useReducer, useState } from 'react'
import { categoriesRepo } from '@/data/categoriesRepo.ts'
import { listItemsRepo } from '@/data/listItemsRepo.ts'
import { listsRepo } from '@/data/listsRepo.ts'
import { productsRepo } from '@/data/productsRepo.ts'
import {
  shoppingRealtime,
  type ShoppingChange,
} from '@/data/shoppingRealtime.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { initialShoppingState, shoppingReducer } from './shoppingState.ts'

/**
 * Data of the Shopping section: categories, lists and product catalog of the
 * house, items of the open list. Read at start, after every (re)connection of the realtime channel
 * and on request; kept up to date by realtime events in between.
 */
export function useShopping(householdId: string, openListId: string | null) {
  const [state, dispatch] = useReducer(shoppingReducer, initialShoppingState)
  const [version, setVersion] = useState(0)

  const reload = useCallback(() => setVersion((value) => value + 1), [])

  /** Shows the answer of a save at once, without waiting for the event. */
  const apply = useCallback(
    (change: ShoppingChange) => dispatch({ type: 'change', change }),
    [],
  )

  useEffect(
    () =>
      shoppingRealtime.subscribe(householdId, {
        onChange: (change) => dispatch({ type: 'change', change }),
        onStatus: (status) => {
          dispatch({ type: 'realtime', status })
          // Events missed while disconnected are not sent again: read again
          if (status === 'live') reload()
        },
      }),
    [householdId, reload],
  )

  useEffect(() => {
    let cancelled = false
    Promise.all([
      categoriesRepo.listAll(householdId),
      listsRepo.listAll(householdId),
      productsRepo.listAll(householdId),
    ]).then(
      ([categories, lists, products]) => {
        if (!cancelled) {
          dispatch({ type: 'loaded', categories, lists, products })
        }
      },
      (error: unknown) => {
        if (!cancelled) {
          dispatch({ type: 'loadFailed', message: errorMessage(error) })
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [householdId, version])

  useEffect(() => {
    if (openListId === null) return
    let cancelled = false
    listItemsRepo.listByList(openListId).then(
      (items) => {
        if (!cancelled) {
          dispatch({ type: 'itemsLoaded', listId: openListId, items })
        }
      },
      (error: unknown) => {
        if (!cancelled) {
          dispatch({ type: 'loadFailed', message: errorMessage(error) })
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [openListId, version])

  return { state, apply, reload }
}
