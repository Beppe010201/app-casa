import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react'
import {
  calendarRealtime,
  type CalendarChange,
} from '@/data/calendarRealtime.ts'
import { calendarsRepo } from '@/data/calendarsRepo.ts'
import { DataError } from '@/data/errors.ts'
import { eventsRepo } from '@/data/eventsRepo.ts'
import { fieldDefinitionsRepo } from '@/data/fieldDefinitionsRepo.ts'
import { localStore } from '@/data/local/localStore.ts'
import { profileRepo } from '@/data/profileRepo.ts'
import { projectSectionsRepo } from '@/data/projectSectionsRepo.ts'
import { wasteTypesRepo } from '@/data/wasteTypesRepo.ts'
import {
  sectionItemsWithPending,
  statusesWithPending,
} from '@/data/sync/pending.ts'
import { isCalendarChange } from '@/data/sync/sendOperation.ts'
import {
  createSyncEngine,
  type Discarded,
  type SyncStatus,
} from '@/data/sync/syncEngine.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { newId } from '@/lib/ids.ts'
import {
  calendarReducer,
  initialCalendarState,
  type CalendarState,
} from './calendarState.ts'

const IDLE: SyncStatus = { pending: [], sending: false, retrying: false }

const ignore = () => undefined

function isNetworkError(error: unknown) {
  return error instanceof DataError && error.code === 'network'
}

/**
 * Data of the Calendars and Differenziata sections: calendars, events,
 * exceptions, "done" and waste types the person can see, plus the calendar
 * filter of the account.
 *
 * - Read first from the copy on the device (opens without a connection),
 *   then from the server, at start, after every reconnection of realtime and
 *   on request; kept up to date by realtime events in between. What arrives
 *   is saved on the device too.
 * - "Done" goes through the queue of the app (works without a connection):
 *   the screen shows the server data with the queued changes on top.
 *   Everything else is saved online only (docs/DECISIONI.md).
 */
export function useCalendars(userId: string, householdId: string) {
  const [state, dispatch] = useReducer(calendarReducer, initialCalendarState)
  const [version, setVersion] = useState(0)
  const [sync, setSync] = useState<SyncStatus>(IDLE)
  const [discarded, setDiscarded] = useState<Discarded[]>([])
  const local = useMemo(() => localStore.forUser(userId), [userId])
  // What is already on screen: the device copy is read only before that
  const shown = useRef({ data: false, hidden: false })
  const hiddenSaved = useRef<string[] | null>(null)

  const reload = useCallback(() => setVersion((value) => value + 1), [])

  /** Shows the answer of a save at once, without waiting for the event. */
  const apply = useCallback(
    (change: CalendarChange) => {
      dispatch({ type: 'change', change })
      void local.applyChange(change).catch(ignore)
    },
    [local],
  )

  // The queue of the app: sends what was left (also shopping changes), then
  // every new "done"
  const engine = useMemo(
    () =>
      createSyncEngine(userId, local, {
        onSynced: (change) => {
          if (isCalendarChange(change)) dispatch({ type: 'change', change })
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

  useEffect(
    () =>
      calendarRealtime.subscribe(householdId, {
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
      if (!shown.current.data) {
        const [saved, hidden] = await Promise.all([
          local.readCalendars().catch(() => null),
          local.readHiddenCalendars().catch(() => null),
        ])
        if (cancelled) return
        if (saved) {
          shown.current = { data: true, hidden: true }
          dispatch({ type: 'loaded', ...saved })
          dispatch({ type: 'hiddenLoaded', hidden: hidden ?? [] })
        }
      }
      let fresh
      try {
        const [
          calendars,
          events,
          exceptions,
          statuses,
          wasteTypes,
          fields,
          sections,
          sectionItems,
        ] = await Promise.all([
          calendarsRepo.listAll(householdId),
          eventsRepo.listAll(householdId),
          eventsRepo.listExceptions(householdId),
          eventsRepo.listStatuses(householdId),
          wasteTypesRepo.listAll(householdId),
          fieldDefinitionsRepo.listAll(householdId),
          projectSectionsRepo.listSections(householdId),
          projectSectionsRepo.listItems(householdId),
        ])
        fresh = {
          calendars,
          events,
          exceptions,
          statuses,
          wasteTypes,
          fields,
          sections,
          sectionItems,
        }
      } catch (error) {
        if (cancelled) return
        // Without a connection the copy on the device stays, without errors
        if (!(shown.current.data && isNetworkError(error))) {
          dispatch({ type: 'loadFailed', message: errorMessage(error) })
        }
        return
      }
      if (cancelled) return
      shown.current.data = true
      dispatch({ type: 'loaded', ...fresh })
      // Copy on the device: if it fails, the app simply needs the connection
      void local.saveCalendars(fresh).catch(ignore)

      // The filter: if it cannot be read, the last one known (or everything)
      try {
        const hidden = await profileRepo.getHiddenCalendars()
        if (cancelled) return
        hiddenSaved.current = hidden
        shown.current.hidden = true
        dispatch({ type: 'hiddenLoaded', hidden })
        void local.saveHiddenCalendars(hidden).catch(ignore)
      } catch {
        if (cancelled || shown.current.hidden) return
        shown.current.hidden = true
        dispatch({ type: 'hiddenLoaded', hidden: [] })
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [householdId, local, version])

  /**
   * Shows or hides calendars at once and saves the choice in the account.
   * Rejects (and goes back to the saved choice) when it cannot be saved.
   */
  const setHidden = useCallback(
    async (hidden: string[]) => {
      dispatch({ type: 'hiddenLoaded', hidden })
      try {
        await profileRepo.setHiddenCalendars(hidden)
        hiddenSaved.current = hidden
        void local.saveHiddenCalendars(hidden).catch(ignore)
      } catch (error) {
        if (hiddenSaved.current !== null) {
          dispatch({ type: 'hiddenLoaded', hidden: hiddenSaved.current })
        }
        throw error
      }
    },
    [local],
  )

  // On screen: the server data with the queued "done" and checks on top
  const view = useMemo<CalendarState>(
    () => ({
      ...state,
      statuses:
        state.statuses &&
        statusesWithPending(state.statuses, sync.pending, userId),
      sectionItems:
        state.sectionItems &&
        sectionItemsWithPending(state.sectionItems, sync.pending, userId),
    }),
    [state, sync.pending, userId],
  )
  const statuses = useRef(view.statuses)
  useEffect(() => {
    statuses.current = view.statuses
  }, [view.statuses])

  /**
   * Marks one occurrence done or not done: into the queue (shown at once),
   * then to the server, which writes who and when. Rejects only if the
   * device cannot save it.
   */
  const setDone = useCallback(
    async (eventId: string, occurrenceKey: string, done: boolean) => {
      const existing = statuses.current?.find(
        (status) =>
          status.eventId === eventId && status.occurrenceKey === occurrenceKey,
      )
      await engine.enqueue({
        kind: 'occurrence.done',
        id: existing?.id ?? newId(),
        householdId,
        eventId,
        occurrenceKey,
        done,
      })
    },
    [engine, householdId],
  )

  /**
   * Checks or unchecks an item of a project section: into the queue (shown
   * at once), then to the server, which writes who and when.
   */
  const setItemChecked = useCallback(
    async (id: string, checked: boolean) => {
      await engine.enqueue({ kind: 'sectionItem.check', id, checked })
    },
    [engine],
  )

  const dismissDiscarded = useCallback(() => setDiscarded([]), [])

  return {
    state: view,
    apply,
    reload,
    setHidden,
    setDone,
    setItemChecked,
    sync,
    discarded,
    dismissDiscarded,
  }
}

export type Calendars = ReturnType<typeof useCalendars>
