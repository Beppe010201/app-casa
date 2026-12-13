// State of the Calendars section, as a pure function (same input events, same
// result; easy to test without a screen), like shoppingState.ts.

import type { CalendarChange } from '@/data/calendarRealtime.ts'
import type { RealtimeStatus } from '@/data/shoppingRealtime.ts'
import type {
  Calendar,
  CalendarEvent,
  EventException,
  OccurrenceStatus,
  WasteType,
} from '@/data/types.ts'
import { applyRowChange, mergeSnapshot } from '@/lib/shopping/sync.ts'

export interface CalendarData {
  calendars: Calendar[]
  events: CalendarEvent[]
  exceptions: EventException[]
  statuses: OccurrenceStatus[]
  wasteTypes: WasteType[]
}

export interface CalendarState {
  /** null until the first read. */
  calendars: Calendar[] | null
  events: CalendarEvent[] | null
  exceptions: EventException[] | null
  statuses: OccurrenceStatus[] | null
  wasteTypes: WasteType[] | null
  /** Calendars hidden by the filter (account preference); null until read. */
  hidden: string[] | null
  realtime: 'connecting' | RealtimeStatus
  loadError: string | null
}

export const initialCalendarState: CalendarState = {
  calendars: null,
  events: null,
  exceptions: null,
  statuses: null,
  wasteTypes: null,
  hidden: null,
  realtime: 'connecting',
  loadError: null,
}

export type CalendarAction =
  | ({ type: 'loaded' } & CalendarData)
  | { type: 'hiddenLoaded'; hidden: string[] }
  | { type: 'loadFailed'; message: string }
  | { type: 'realtime'; status: RealtimeStatus }
  /** From another device, or the answer of our own save. */
  | { type: 'change'; change: CalendarChange }

export function calendarReducer(
  state: CalendarState,
  action: CalendarAction,
): CalendarState {
  switch (action.type) {
    case 'loaded':
      return {
        ...state,
        calendars: mergeSnapshot(state.calendars, action.calendars),
        events: mergeSnapshot(state.events, action.events),
        exceptions: mergeSnapshot(state.exceptions, action.exceptions),
        statuses: mergeSnapshot(state.statuses, action.statuses),
        wasteTypes: mergeSnapshot(state.wasteTypes, action.wasteTypes),
        loadError: null,
      }
    case 'hiddenLoaded':
      return { ...state, hidden: action.hidden }
    case 'loadFailed':
      return { ...state, loadError: action.message }
    case 'realtime':
      return { ...state, realtime: action.status }
    case 'change':
      return applyChange(state, action.change)
  }
}

function applyChange(
  state: CalendarState,
  change: CalendarChange,
): CalendarState {
  switch (change.table) {
    case 'calendars':
      return state.calendars === null
        ? state
        : { ...state, calendars: applyRowChange(state.calendars, change) }
    case 'events':
      return state.events === null
        ? state
        : { ...state, events: applyRowChange(state.events, change) }
    case 'exceptions':
      return state.exceptions === null
        ? state
        : { ...state, exceptions: applyRowChange(state.exceptions, change) }
    case 'statuses':
      return state.statuses === null
        ? state
        : { ...state, statuses: applyRowChange(state.statuses, change) }
    case 'wasteTypes':
      return state.wasteTypes === null
        ? state
        : { ...state, wasteTypes: applyRowChange(state.wasteTypes, change) }
  }
}

/** True once everything needed by the views has been read. */
export function isReady(
  state: CalendarState,
): state is CalendarState & CalendarData & { hidden: string[] } {
  return (
    state.calendars !== null &&
    state.events !== null &&
    state.exceptions !== null &&
    state.statuses !== null &&
    state.wasteTypes !== null &&
    state.hidden !== null
  )
}
