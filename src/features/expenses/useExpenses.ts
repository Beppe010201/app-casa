import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react'
import { DataError } from '@/data/errors.ts'
import {
  expenseBudgetsRepo,
  expenseCategoriesRepo,
  expensesRepo,
} from '@/data/expensesRepo.ts'
import {
  expensesRealtime,
  type ExpenseChange,
} from '@/data/expensesRealtime.ts'
import { localStore } from '@/data/local/localStore.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { expenseReducer, initialExpenseState } from './expensesState.ts'

const ignore = () => undefined

function isNetworkError(error: unknown) {
  return error instanceof DataError && error.code === 'network'
}

/**
 * Data of the Spese section: categories, expenses and budgets.
 *
 * - Read first from the copy on the device (opens without a connection),
 *   then from the server, at start, after every reconnection of realtime and
 *   on request; kept up to date by realtime events in between. What arrives
 *   is saved on the device too.
 * - Changes are saved online only: without a connection the expenses can be
 *   read, not changed (choice of the user, docs/DECISIONI.md).
 */
export function useExpenses(userId: string, householdId: string) {
  const [state, dispatch] = useReducer(expenseReducer, initialExpenseState)
  const [version, setVersion] = useState(0)
  const local = useMemo(() => localStore.forUser(userId), [userId])
  const shown = useRef(false)

  const reload = useCallback(() => setVersion((value) => value + 1), [])

  /** Shows the answer of a save at once, without waiting for the event. */
  const apply = useCallback(
    (change: ExpenseChange) => {
      dispatch({ type: 'change', change })
      void local.applyExpenseChange(change).catch(ignore)
    },
    [local],
  )

  useEffect(
    () =>
      expensesRealtime.subscribe(householdId, {
        onChange: (change) => {
          dispatch({ type: 'change', change })
          void local.applyExpenseChange(change).catch(ignore)
        },
        onStatus: (status) => {
          dispatch({ type: 'realtime', status })
          // Events missed while disconnected are not sent again: read again
          if (status === 'live') reload()
        },
      }),
    [householdId, local, reload],
  )

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!shown.current) {
        const saved = await local.readExpenses().catch(() => null)
        if (cancelled) return
        if (saved) {
          shown.current = true
          dispatch({ type: 'loaded', ...saved })
        }
      }
      let fresh
      try {
        const [expenseCategories, expenses, expenseBudgets] = await Promise.all(
          [
            expenseCategoriesRepo.listAll(householdId),
            expensesRepo.listAll(householdId),
            expenseBudgetsRepo.listAll(householdId),
          ],
        )
        fresh = { expenseCategories, expenses, expenseBudgets }
      } catch (error) {
        if (cancelled) return
        // Without a connection the copy on the device stays, without errors
        if (!(shown.current && isNetworkError(error))) {
          dispatch({ type: 'loadFailed', message: errorMessage(error) })
        }
        return
      }
      if (cancelled) return
      shown.current = true
      dispatch({ type: 'loaded', ...fresh })
      // Copy on the device: if it fails, the app simply needs the connection
      void local.saveExpenses(fresh).catch(ignore)
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [householdId, local, version])

  return { state, apply, reload }
}

export type Expenses = ReturnType<typeof useExpenses>
