// Calendar rows for tests (made-up data only).

import type {
  Calendar,
  CalendarEvent,
  EventException,
  OccurrenceStatus,
} from '@/data/types.ts'

export const T = '2026-12-10T10:00:00.000Z'
export const CAL_ID = '44444444-4444-4444-8444-444444444444'
export const EVENT_ID = '77777777-7777-4777-8777-777777777777'

export function calendar(changes: Partial<Calendar> = {}): Calendar {
  return {
    id: CAL_ID,
    name: 'Casa',
    icon: '🏠',
    color: '#0d9488',
    position: 0,
    visibility: 'shared',
    ownerId: null,
    trackDone: true,
    updatedAt: T,
    ...changes,
  }
}

/** Every Monday 09:00–10:00 (Rome) from 4 January 2027. */
export function weeklyEvent(
  changes: Partial<CalendarEvent> = {},
): CalendarEvent {
  return {
    id: EVENT_ID,
    calendarId: CAL_ID,
    title: 'Pulizie',
    color: null,
    description: null,
    timing: {
      allDay: false,
      startAt: '2027-01-04T08:00:00.000Z',
      endAt: '2027-01-04T09:00:00.000Z',
      timezone: 'Europe/Rome',
    },
    rrule: 'FREQ=WEEKLY;BYDAY=MO',
    createdAt: T,
    updatedAt: T,
    ...changes,
  }
}

export const CANCELLED: EventException = {
  id: '88888888-8888-4888-8888-888888888888',
  eventId: EVENT_ID,
  occurrenceKey: '2027-01-25',
  action: 'cancelled',
  updatedAt: T,
}

export function status(
  occurrenceKey: string,
  done: boolean,
  changes: Partial<OccurrenceStatus> = {},
): OccurrenceStatus {
  return {
    id: `99999999-9999-4999-8999-${occurrenceKey.replaceAll('-', '').padStart(12, '0')}`,
    eventId: EVENT_ID,
    occurrenceKey,
    done,
    doneBy: done ? '11111111-1111-4111-8111-111111111111' : null,
    doneAt: done ? T : null,
    updatedAt: T,
    ...changes,
  }
}
