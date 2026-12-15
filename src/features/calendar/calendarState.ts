// State of the Calendars section (and of Differenziata and Progetti), as a
// pure function (same input events, same result; easy to test without a
// screen), like shoppingState.ts.

import type { CalendarChange } from '@/data/calendarRealtime.ts'
import type { RealtimeStatus } from '@/data/shoppingRealtime.ts'
import type {
  Calendar,
  CalendarEvent,
  EventException,
  FieldDefinition,
  OccurrenceStatus,
  ProjectSection,
  SectionItem,
  WasteType,
} from '@/data/types.ts'
import { applyRowChange, mergeSnapshot } from '@/lib/shopping/sync.ts'

export interface CalendarData {
  calendars: Calendar[]
  events: CalendarEvent[]
  exceptions: EventException[]
  statuses: OccurrenceStatus[]
  wasteTypes: WasteType[]
  /** All custom fields: those of the calendars are used here. */
  fields: FieldDefinition[]
  sections: ProjectSection[]
  sectionItems: SectionItem[]
}

type Tables = keyof CalendarData

export type CalendarState = {
  /** null until the first read. */
  [T in Tables]: CalendarData[T] | null
} & {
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
  fields: null,
  sections: null,
  sectionItems: null,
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
        fields: mergeSnapshot(state.fields, action.fields),
        sections: mergeSnapshot(state.sections, action.sections),
        sectionItems: mergeSnapshot(state.sectionItems, action.sectionItems),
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
  const rows = state[change.table]
  if (rows === null) return state
  // Same rule for every table: an older version never replaces a newer one
  return {
    ...state,
    [change.table]: applyRowChange(
      rows as { id: string; updatedAt: string }[],
      change as Parameters<typeof applyRowChange>[1],
    ),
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
    state.fields !== null &&
    state.sections !== null &&
    state.sectionItems !== null &&
    state.hidden !== null
  )
}
