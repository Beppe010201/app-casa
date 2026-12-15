// Calendar rows for tests (made-up data only).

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
    kind: 'standard',
    ownerId: null,
    trackDone: true,
    templateId: null,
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
    rdates: null,
    wasteTypeId: null,
    isProject: false,
    customFields: {},
    templateId: null,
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

export const WASTE_CAL_ID = '45454545-4545-4545-8545-454545454545'
export const GLASS_ID = '46464646-4646-4646-8646-464646464646'
export const PAPER_ID = '47474747-4747-4747-8747-474747474747'

/** The waste calendar of the house. */
export function wasteCalendar(changes: Partial<Calendar> = {}): Calendar {
  return calendar({
    id: WASTE_CAL_ID,
    name: 'Differenziata',
    icon: '♻️',
    color: '#16a34a',
    position: 1,
    kind: 'waste',
    trackDone: false,
    ...changes,
  })
}

export function wasteType(changes: Partial<WasteType> = {}): WasteType {
  return {
    id: GLASS_ID,
    name: 'Vetro',
    icon: '🍾',
    color: '#16a34a',
    instructions: 'Senza tappi',
    position: 0,
    updatedAt: T,
    ...changes,
  }
}

export const PROJECT_ID = '7c7c7c7c-7c7c-4c7c-8c7c-7c7c7c7c7c7c'
export const SECTION_ID = '7a7a7a7a-7a7a-4a7a-8a7a-7a7a7a7a7a7a'

/** A custom field of the calendar Casa. */
export function field(changes: Partial<FieldDefinition> = {}): FieldDefinition {
  return {
    id: '7b7b7b7b-7b7b-4b7b-8b7b-7b7b7b7b7b7b',
    calendarId: CAL_ID,
    listId: null,
    key: 'costo',
    label: 'Costo',
    type: 'number',
    options: { unit: '€' },
    required: false,
    position: 0,
    updatedAt: T,
    ...changes,
  }
}

/** A single all-day project, 1–3 March 2027. */
export function project(changes: Partial<CalendarEvent> = {}): CalendarEvent {
  return weeklyEvent({
    id: PROJECT_ID,
    title: 'Trasloco',
    timing: { allDay: true, startDate: '2027-03-01', endDate: '2027-03-03' },
    rrule: null,
    isProject: true,
    ...changes,
  })
}

export function section(changes: Partial<ProjectSection> = {}): ProjectSection {
  return {
    id: SECTION_ID,
    eventId: PROJECT_ID,
    title: 'Da fare',
    type: 'checklist',
    body: null,
    position: 0,
    updatedAt: T,
    ...changes,
  }
}

export function sectionItem(
  id: string,
  text: string,
  changes: Partial<SectionItem> = {},
): SectionItem {
  return {
    id,
    sectionId: SECTION_ID,
    text,
    quantity: null,
    unit: null,
    checked: false,
    checkedBy: null,
    checkedAt: null,
    position: 0,
    createdAt: T,
    updatedAt: T,
    ...changes,
  }
}

/** Glass collected on chosen days (all day). */
export function chosenDatesEvent(
  dates: string[],
  changes: Partial<CalendarEvent> = {},
): CalendarEvent {
  return weeklyEvent({
    id: '78787878-7878-4878-8878-787878787878',
    calendarId: WASTE_CAL_ID,
    wasteTypeId: GLASS_ID,
    title: 'Vetro',
    color: '#16a34a',
    timing: { allDay: true, startDate: dates[0]!, endDate: dates[0]! },
    rrule: null,
    rdates: dates,
    ...changes,
  })
}
