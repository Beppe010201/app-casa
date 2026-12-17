import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  CalendarEvent,
  EventException,
  OccurrenceStatus,
} from '@/data/types.ts'
import type { EventFormValues } from '@/lib/validation/eventForms.ts'
import {
  deleteEvent,
  saveEvent,
  timingFrom,
  type OpenedOccurrence,
} from './eventActions.ts'

const repo = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  setException: vi.fn(),
  removeException: vi.fn(),
  setDone: vi.fn(),
}))
vi.mock('@/data/eventsRepo.ts', () => ({ eventsRepo: repo }))
vi.mock('@/lib/ids.ts', () => ({ newId: () => 'new-event' }))

const HOUSE = 'house'
const CAL = '44444444-4444-4444-8444-444444444444'
const T = '2026-12-10T10:00:00.000Z'

// Every Monday at 09:00-10:00 from 4 Jan 2027
const weekly: CalendarEvent = {
  id: 'ev',
  calendarId: CAL,
  title: 'Palestra',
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
}

// The occurrence of Monday 18 January, as the form shows it
const opened: OpenedOccurrence = {
  key: '2027-01-18',
  timing: {
    allDay: false,
    startAt: '2027-01-18T08:00:00.000Z',
    endAt: '2027-01-18T09:00:00.000Z',
    timezone: 'Europe/Rome',
  },
}

function values(changes: Partial<EventFormValues> = {}): EventFormValues {
  return {
    calendarId: CAL,
    title: 'Palestra',
    color: null,
    description: null,
    customFields: {},
    timing: opened.timing,
    repeat: {
      frequency: 'weekly',
      interval: 1,
      weekdays: [0],
      monthlyMode: 'day',
      end: { kind: 'never' },
    },
    rrule: 'FREQ=WEEKLY;BYDAY=MO',
    rdates: null,
    wasteTypeId: null,
    ...changes,
  }
}

const at = (date: string, time: string) =>
  ({
    allDay: false,
    startAt: `${date}T${time}:00.000Z`,
    endAt: `${date}T${String(Number(time.slice(0, 2)) + 1).padStart(2, '0')}${time.slice(2)}:00.000Z`,
    timezone: 'Europe/Rome',
  }) as const

beforeEach(() => {
  vi.resetAllMocks()
  repo.create.mockImplementation(async (input) => ({
    ...weekly,
    ...input,
    id: input.id ?? 'created',
  }))
  repo.update.mockImplementation(async (id, changes) => ({
    ...weekly,
    ...changes,
    id,
  }))
  repo.setException.mockImplementation(
    async (_house, eventId, occurrenceKey, change) => ({
      id: `exc-${occurrenceKey}`,
      eventId,
      occurrenceKey,
      updatedAt: T,
      ...change,
    }),
  )
  repo.setDone.mockImplementation(async (input) => ({
    id: `st-${input.occurrenceKey}`,
    eventId: input.eventId,
    occurrenceKey: input.occurrenceKey,
    done: input.done,
    doneBy: null,
    doneAt: T,
    updatedAt: T,
  }))
})

const base = {
  householdId: HOUSE,
  event: weekly,
  opened,
  exceptions: [] as EventException[],
  statuses: [] as OccurrenceStatus[],
}

describe('timingFrom', () => {
  it('moves a timed event to another day keeping time and length, across the clock change', () => {
    expect(
      timingFrom(
        {
          allDay: false,
          startAt: '2027-03-20T08:00:00.000Z', // 09:00 winter time
          endAt: '2027-03-20T09:30:00.000Z',
          timezone: 'Europe/Rome',
        },
        '2027-03-29',
      ),
    ).toEqual({
      allDay: false,
      startAt: '2027-03-29T07:00:00.000Z', // 09:00 summer time
      endAt: '2027-03-29T08:30:00.000Z',
      timezone: 'Europe/Rome',
    })
  })
})

describe('saveEvent', () => {
  it('a single event is simply updated', async () => {
    const single = { ...weekly, rrule: null }
    await saveEvent({
      ...base,
      event: single,
      scope: 'all',
      values: values({ title: 'Nuoto', repeat: null, rrule: null }),
    })
    expect(repo.update).toHaveBeenCalledWith('ev', {
      calendarId: CAL,
      title: 'Nuoto',
      color: null,
      description: null,
      timing: opened.timing,
      rrule: null,
      rdates: null,
      wasteTypeId: null,
      customFields: {},
    })
  })

  it('a project taken out of its calendar keeps the values of its fields', async () => {
    const project = {
      ...weekly,
      rrule: null,
      isProject: true,
      customFields: { costo: 40 },
    }
    await saveEvent({
      ...base,
      event: project,
      scope: 'all',
      values: values({
        calendarId: null,
        repeat: null,
        rrule: null,
        customFields: {},
      }),
    })
    expect(repo.update).toHaveBeenCalledWith(
      'ev',
      expect.objectContaining({
        calendarId: null,
        customFields: { costo: 40 },
      }),
    )
  })

  it('all: moving the shown occurrence by a day moves the whole series', async () => {
    // Monday 18 → Tuesday 19 at 18:00 (UTC 17:00), now on Tuesdays
    const timing = at('2027-01-19', '17:00')
    await saveEvent({
      ...base,
      scope: 'all',
      values: values({
        timing,
        repeat: { ...values().repeat!, weekdays: [1] },
        rrule: 'FREQ=WEEKLY;BYDAY=TU',
        rdates: null,
        wasteTypeId: null,
      }),
    })
    expect(repo.update).toHaveBeenCalledWith(
      'ev',
      expect.objectContaining({
        timing: {
          allDay: false,
          startAt: '2027-01-05T17:00:00.000Z',
          endAt: '2027-01-05T18:00:00.000Z',
          timezone: 'Europe/Rome',
        },
        rrule: 'FREQ=WEEKLY;BYDAY=TU',
        rdates: null,
        wasteTypeId: null,
      }),
    )
  })

  it('only this, new time: the occurrence is moved', async () => {
    const timing = at('2027-01-18', '17:00')
    const changes = await saveEvent({
      ...base,
      scope: 'only',
      values: values({ timing }),
    })
    expect(repo.setException).toHaveBeenCalledWith(HOUSE, 'ev', '2027-01-18', {
      action: 'moved',
      timing,
    })
    expect(repo.create).not.toHaveBeenCalled()
    expect(changes).toHaveLength(1)
  })

  it('only this, nothing changed: nothing is saved', async () => {
    expect(
      await saveEvent({ ...base, scope: 'only', values: values() }),
    ).toEqual([])
    expect(repo.setException).not.toHaveBeenCalled()
  })

  it('only this, new title: cancelled in the series, a single event instead', async () => {
    await saveEvent({
      ...base,
      scope: 'only',
      values: values({ title: 'Palestra con Marta' }),
    })
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Palestra con Marta', rrule: null }),
    )
    expect(repo.setException).toHaveBeenCalledWith(HOUSE, 'ev', '2027-01-18', {
      action: 'cancelled',
    })
  })

  it('only this, new color: a single event with that color instead', async () => {
    await saveEvent({
      ...base,
      scope: 'only',
      values: values({ color: '#dc2626' }),
    })
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ color: '#dc2626', rrule: null }),
    )
    expect(repo.setException).toHaveBeenCalledWith(HOUSE, 'ev', '2027-01-18', {
      action: 'cancelled',
    })
  })

  it('all: the color of the whole series changes, back to the calendar with null', async () => {
    await saveEvent({
      ...base,
      event: { ...weekly, color: '#dc2626' },
      scope: 'all',
      values: values({ color: null }),
    })
    expect(repo.update).toHaveBeenCalledWith(
      'ev',
      expect.objectContaining({ color: null }),
    )
  })

  it('this and the following: new series first, then the old one ends', async () => {
    const order: string[] = []
    repo.create.mockImplementation(async (input) => {
      order.push('create')
      return { ...weekly, ...input }
    })
    repo.update.mockImplementation(async (id, changes) => {
      order.push('update')
      return { ...weekly, ...changes, id }
    })
    await saveEvent({
      ...base,
      scope: 'following',
      values: values({ title: 'Nuoto' }),
      exceptions: [
        {
          id: 'x1',
          eventId: 'ev',
          occurrenceKey: '2027-01-11',
          action: 'cancelled',
          updatedAt: T,
        },
        {
          id: 'x2',
          eventId: 'ev',
          occurrenceKey: '2027-02-01',
          action: 'cancelled',
          updatedAt: T,
        },
      ],
      statuses: [
        {
          id: 's1',
          eventId: 'ev',
          occurrenceKey: '2027-01-25',
          done: true,
          doneBy: null,
          doneAt: T,
          updatedAt: T,
        },
      ],
    })
    expect(order).toEqual(['create', 'update'])
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'new-event',
        title: 'Nuoto',
        rrule: 'FREQ=WEEKLY;BYDAY=MO',
        rdates: null,
        wasteTypeId: null,
      }),
    )
    expect(repo.update).toHaveBeenCalledWith('ev', {
      rrule: 'FREQ=WEEKLY;BYDAY=MO;UNTIL=20270117',
    })
    // Only the exception from here on moves to the new series
    expect(repo.setException).toHaveBeenCalledTimes(1)
    expect(repo.setException).toHaveBeenCalledWith(
      HOUSE,
      'new-event',
      '2027-02-01',
      { action: 'cancelled' },
    )
    expect(repo.setDone).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: 'new-event',
        occurrenceKey: '2027-01-25',
      }),
    )
  })

  it('this and the following with a number of times: the new series gets the ones left', async () => {
    const counted = { ...weekly, rrule: 'FREQ=WEEKLY;BYDAY=MO;COUNT=5' }
    await saveEvent({
      ...base,
      event: counted,
      scope: 'following',
      values: values({
        title: 'Nuoto',
        rrule: 'FREQ=WEEKLY;BYDAY=MO;COUNT=5',
        rdates: null,
        wasteTypeId: null,
      }),
    })
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ rrule: 'FREQ=WEEKLY;BYDAY=MO;COUNT=3' }),
    )
  })

  it('this and the following on the first occurrence: the whole series', async () => {
    await saveEvent({
      ...base,
      opened: { key: '2027-01-04', timing: weekly.timing },
      scope: 'following',
      values: values({ title: 'Nuoto', timing: weekly.timing }),
    })
    expect(repo.create).not.toHaveBeenCalled()
    expect(repo.update).toHaveBeenCalledWith(
      'ev',
      expect.objectContaining({ title: 'Nuoto' }),
    )
  })
})

describe('deleteEvent', () => {
  it('only this: the occurrence is cancelled', async () => {
    await deleteEvent({
      householdId: HOUSE,
      event: weekly,
      opened,
      scope: 'only',
    })
    expect(repo.setException).toHaveBeenCalledWith(HOUSE, 'ev', '2027-01-18', {
      action: 'cancelled',
    })
    expect(repo.remove).not.toHaveBeenCalled()
  })

  it('this and the following: the series ends the day before', async () => {
    await deleteEvent({
      householdId: HOUSE,
      event: weekly,
      opened,
      scope: 'following',
    })
    expect(repo.update).toHaveBeenCalledWith('ev', {
      rrule: 'FREQ=WEEKLY;BYDAY=MO;UNTIL=20270117',
    })
  })

  it('this and the following from the first one, or all: the event goes', async () => {
    const changes = await deleteEvent({
      householdId: HOUSE,
      event: weekly,
      opened: { key: '2027-01-04', timing: weekly.timing },
      scope: 'following',
    })
    expect(changes).toEqual([{ table: 'events', kind: 'delete', id: 'ev' }])
    await deleteEvent({
      householdId: HOUSE,
      event: weekly,
      opened,
      scope: 'all',
    })
    expect(repo.remove).toHaveBeenCalledTimes(2)
  })
})

describe('collections on chosen dates', () => {
  const allDay = (day: string) =>
    ({ allDay: true, startDate: day, endDate: day }) as const
  const glass: CalendarEvent = {
    ...weekly,
    id: 'glass',
    title: 'Vetro',
    wasteTypeId: 'type',
    timing: allDay('2027-01-07'),
    rrule: null,
    rdates: ['2027-01-07', '2027-02-04', '2027-03-04'],
  }

  it('deleting one date takes it out of the list; the event starts on the first left', async () => {
    const changes = await deleteEvent({
      householdId: HOUSE,
      event: glass,
      opened: { key: '2027-01-07', timing: glass.timing },
      scope: 'only',
    })
    expect(repo.update).toHaveBeenCalledWith('glass', {
      rdates: ['2027-02-04', '2027-03-04'],
      timing: allDay('2027-02-04'),
    })
    expect(repo.setException).not.toHaveBeenCalled()
    expect(changes).toHaveLength(1)
  })

  it('deleting the last date left deletes the event', async () => {
    const single = { ...glass, rdates: ['2027-01-07'] }
    const changes = await deleteEvent({
      householdId: HOUSE,
      event: single,
      opened: { key: '2027-01-07', timing: single.timing },
      scope: 'only',
    })
    expect(repo.remove).toHaveBeenCalledWith('glass')
    expect(changes).toEqual([{ table: 'events', kind: 'delete', id: 'glass' }])
  })

  it('a series that becomes chosen dates loses its exceptions', async () => {
    const exception: EventException = {
      id: 'exc',
      eventId: 'ev',
      occurrenceKey: '2027-01-25',
      action: 'cancelled',
      updatedAt: T,
    }
    const other = { ...exception, id: 'other', eventId: 'another-event' }
    const changes = await saveEvent({
      ...base,
      exceptions: [exception, other],
      scope: 'all',
      values: values({
        timing: allDay('2027-01-05'),
        repeat: null,
        rrule: null,
        rdates: ['2027-01-05', '2027-01-19'],
      }),
    })
    expect(repo.removeException).toHaveBeenCalledTimes(1)
    expect(repo.removeException).toHaveBeenCalledWith('exc')
    expect(repo.update).toHaveBeenCalledWith(
      'ev',
      expect.objectContaining({
        timing: allDay('2027-01-05'),
        rrule: null,
        rdates: ['2027-01-05', '2027-01-19'],
      }),
    )
    expect(changes[0]).toEqual({
      table: 'exceptions',
      kind: 'delete',
      id: 'exc',
    })
  })

  it('a collection is saved with its type, an empty title and no color', async () => {
    await saveEvent({
      ...base,
      event: glass,
      opened: { key: '2027-01-07', timing: glass.timing },
      scope: 'all',
      values: values({
        wasteTypeId: 'type',
        title: '',
        timing: allDay('2027-01-07'),
        repeat: null,
        rrule: null,
        rdates: ['2027-01-07', '2027-02-04'],
      }),
    })
    expect(repo.update).toHaveBeenCalledWith(
      'glass',
      expect.objectContaining({
        wasteTypeId: 'type',
        title: '',
        color: null,
        rdates: ['2027-01-07', '2027-02-04'],
      }),
    )
  })
})
