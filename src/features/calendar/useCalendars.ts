import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import {
  calendarRealtime,
  type CalendarChange,
} from '@/data/calendarRealtime.ts'
import { calendarsRepo } from '@/data/calendarsRepo.ts'
import { eventsRepo } from '@/data/eventsRepo.ts'
import { profileRepo } from '@/data/profileRepo.ts'
import type { OccurrenceStatus } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { newId } from '@/lib/ids.ts'
import { calendarReducer, initialCalendarState } from './calendarState.ts'

/**
 * Data of the Calendars section: calendars, events, exceptions and "done"
 * the person can see, plus the calendar filter of the account.
 *
 * Read from the server at start, after every reconnection of realtime and on
 * request; kept up to date by realtime events in between.
 */
export function useCalendars(userId: string, householdId: string) {
  const [state, dispatch] = useReducer(calendarReducer, initialCalendarState)
  const [version, setVersion] = useState(0)
  const hiddenSaved = useRef<string[] | null>(null)
  const statuses = useRef(state.statuses)
  useEffect(() => {
    statuses.current = state.statuses
  }, [state.statuses])

  const reload = useCallback(() => setVersion((value) => value + 1), [])

  /** Shows the answer of a save at once, without waiting for the event. */
  const apply = useCallback((change: CalendarChange) => {
    dispatch({ type: 'change', change })
  }, [])

  useEffect(
    () =>
      calendarRealtime.subscribe(householdId, {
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
    async function load() {
      try {
        const [calendars, events, exceptions, statuses] = await Promise.all([
          calendarsRepo.listAll(householdId),
          eventsRepo.listAll(householdId),
          eventsRepo.listExceptions(householdId),
          eventsRepo.listStatuses(householdId),
        ])
        if (cancelled) return
        dispatch({ type: 'loaded', calendars, events, exceptions, statuses })
      } catch (error) {
        if (!cancelled) {
          dispatch({ type: 'loadFailed', message: errorMessage(error) })
        }
        return
      }
      // The filter: if it cannot be read, everything is shown
      const hidden = await profileRepo.getHiddenCalendars().catch(() => [])
      if (cancelled) return
      hiddenSaved.current = hidden
      dispatch({ type: 'hiddenLoaded', hidden })
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [householdId, version])

  /**
   * Shows or hides calendars at once and saves the choice in the account.
   * Rejects (and goes back to the saved choice) when it cannot be saved.
   */
  const setHidden = useCallback(async (hidden: string[]) => {
    dispatch({ type: 'hiddenLoaded', hidden })
    try {
      await profileRepo.setHiddenCalendars(hidden)
      hiddenSaved.current = hidden
    } catch (error) {
      if (hiddenSaved.current !== null) {
        dispatch({ type: 'hiddenLoaded', hidden: hiddenSaved.current })
      }
      throw error
    }
  }, [])

  /**
   * Marks one occurrence done or not done: shown at once, then confirmed by
   * the server (who and when are written by the database). Rejects, and
   * reads again, when it cannot be saved.
   */
  const setDone = useCallback(
    async (eventId: string, occurrenceKey: string, done: boolean) => {
      const existing = statuses.current?.find(
        (status) =>
          status.eventId === eventId && status.occurrenceKey === occurrenceKey,
      )
      const shown: OccurrenceStatus = {
        id: existing?.id ?? newId(),
        eventId,
        occurrenceKey,
        done,
        doneBy: done ? userId : null,
        doneAt: done ? new Date().toISOString() : null,
        // Not newer than the server's answer, which must replace it
        updatedAt: existing?.updatedAt ?? '',
      }
      dispatch({
        type: 'change',
        change: { table: 'statuses', kind: 'upsert', row: shown },
      })
      try {
        const saved = await eventsRepo.setDone({
          householdId,
          eventId,
          occurrenceKey,
          done,
          id: shown.id,
        })
        dispatch({
          type: 'change',
          change: { table: 'statuses', kind: 'upsert', row: saved },
        })
      } catch (error) {
        reload()
        throw error
      }
    },
    [userId, householdId, reload],
  )

  return { state, apply, reload, setHidden, setDone }
}

export type Calendars = ReturnType<typeof useCalendars>
