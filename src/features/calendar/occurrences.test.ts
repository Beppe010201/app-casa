import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  Calendar,
  CalendarEvent,
  EventException,
  OccurrenceStatus,
} from '@/data/types.ts'
import {
  dayTitle,
  monthTitle,
  occurrenceSpan,
  rangeTitle,
  relativeDay,
  shortDay,
  timeOnDay,
} from './format.ts'
import {
  dotColors,
  findOccurrence,
  NO_CALENDAR_COLOR,
  occurrencesBetween,
  onDay,
  type CalendarRows,
} from './occurrences.ts'

const T = '2026-12-10T10:00:00.000Z'

function calendar(id: string, position: number): Calendar {
  return {
    id,
    name: id,
    icon: '📅',
    color: '#0d9488',
    position,
    visibility: 'shared',
    kind: 'standard',
    ownerId: null,
    trackDone: true,
    templateId: null,
    updatedAt: T,
  }
}

// Every Monday 09:00-10:00 (Rome) from 4 Jan 2027
const gym: CalendarEvent = {
  id: 'gym',
  calendarId: 'casa',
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

// All day, 11-12 Jan 2027, other calendar
const trip: CalendarEvent = {
  id: 'trip',
  calendarId: 'lavoro',
  title: 'Trasferta',
  color: null,
  description: null,
  timing: { allDay: true, startDate: '2027-01-11', endDate: '2027-01-12' },
  rrule: null,
  rdates: null,
  wasteTypeId: null,
  isProject: false,
  customFields: {},
  templateId: null,
  createdAt: T,
  updatedAt: T,
}

const moved: EventException = {
  id: 'x1',
  eventId: 'gym',
  occurrenceKey: '2027-01-18',
  action: 'moved',
  timing: {
    allDay: false,
    startAt: '2027-02-02T17:00:00.000Z',
    endAt: '2027-02-02T18:00:00.000Z',
    timezone: 'Europe/Rome',
  },
  updatedAt: T,
}

const cancelled: EventException = {
  id: 'x2',
  eventId: 'gym',
  occurrenceKey: '2027-01-25',
  action: 'cancelled',
  updatedAt: T,
}

const done: OccurrenceStatus = {
  id: 's1',
  eventId: 'gym',
  occurrenceKey: '2027-01-11',
  done: true,
  doneBy: 'u1',
  doneAt: T,
  updatedAt: T,
}

const rows: CalendarRows = {
  calendars: [calendar('casa', 0), calendar('lavoro', 1)],
  events: [gym, trip],
  exceptions: [moved, cancelled],
  statuses: [done],
}

describe('occurrencesBetween', () => {
  it('lists the occurrences in order, with calendar and status', () => {
    const list = occurrencesBetween(rows, [], '2027-01-04', '2027-01-17')
    expect(list.map((o) => [o.event.id, o.key])).toEqual([
      ['gym', '2027-01-04'],
      ['trip', '2027-01-11'],
      ['gym', '2027-01-11'],
    ])
    expect(list[2]!.status?.done).toBe(true)
    expect(list[0]!.status).toBeNull()
    expect(list[1]!.calendar?.id).toBe('lavoro')
  })

  it('leaves out hidden calendars and events of unknown calendars', () => {
    expect(
      occurrencesBetween(rows, ['lavoro'], '2027-01-04', '2027-01-17').map(
        (o) => o.event.id,
      ),
    ).toEqual(['gym', 'gym'])
    const orphan = { ...trip, calendarId: 'deleted' }
    expect(
      occurrencesBetween(
        { ...rows, events: [orphan] },
        [],
        '2027-01-01',
        '2027-01-31',
      ),
    ).toEqual([])
  })

  it('color: the event own one, otherwise the calendar one', () => {
    const red = { ...trip, color: '#dc2626' }
    const list = occurrencesBetween(
      { ...rows, events: [gym, red] },
      [],
      '2027-01-11',
      '2027-01-11',
    )
    expect(list.map((o) => [o.event.id, o.color])).toEqual([
      ['trip', '#dc2626'],
      ['gym', '#0d9488'],
    ])
  })

  it('applies cancelled and moved exceptions', () => {
    const keys = occurrencesBetween(rows, [], '2027-01-18', '2027-01-31').map(
      (o) => o.key,
    )
    expect(keys).not.toContain('2027-01-18')
    expect(keys).not.toContain('2027-01-25')
    const feb = occurrencesBetween(rows, [], '2027-02-02', '2027-02-02')
    expect(feb.map((o) => [o.key, o.moved])).toEqual([['2027-01-18', true]])
  })
})

describe('onDay', () => {
  it('keeps the occurrences touching the day, also multi-day ones', () => {
    const list = occurrencesBetween(rows, [], '2027-01-04', '2027-01-17')
    expect(onDay(list, '2027-01-12').map((o) => o.event.id)).toEqual(['trip'])
    expect(onDay(list, '2027-01-11')).toHaveLength(2)
    expect(onDay(list, '2027-01-13')).toEqual([])
  })
})

describe('dotColors', () => {
  const on = (event: CalendarEvent, calendarId: string, color: string | null) =>
    ({ ...event, id: `${event.id}-${color}`, calendarId, color }) as const

  it('one dot per different color, in calendar order, at most 3', () => {
    const blue = { ...calendar('blu', 0), color: '#2563eb' }
    const day = (events: CalendarEvent[]) =>
      onDay(
        occurrencesBetween(
          {
            calendars: [blue, calendar('casa', 1), calendar('lavoro', 2)],
            events,
            exceptions: [],
            statuses: [],
          },
          [],
          '2027-01-04',
          '2027-01-04',
        ),
        '2027-01-04',
      )
    // Two events in the same calendar with the same color: one dot
    expect(
      dotColors(day([on(gym, 'lavoro', null), on(gym, 'casa', null)])),
    ).toEqual(['#0d9488'])
    // Same calendar, own colors: one dot each; the first calendar goes first
    expect(
      dotColors(
        day([
          on(gym, 'lavoro', '#dc2626'),
          on(gym, 'casa', '#16a34a'),
          on(gym, 'casa', null),
          on(gym, 'blu', null),
          on(gym, 'lavoro', '#9333ea'),
        ]),
      ),
    ).toEqual(['#2563eb', '#16a34a', '#0d9488'])
  })
})

describe('findOccurrence', () => {
  it('finds an occurrence by its original day, also when moved', () => {
    expect(findOccurrence(rows, 'gym', '2027-01-11')?.key).toBe('2027-01-11')
    const found = findOccurrence(rows, 'gym', '2027-01-18')
    expect(found?.moved).toBe(true)
    expect(found?.startDate).toBe('2027-02-02')
  })

  it('returns null for cancelled, missing days and unknown events', () => {
    expect(findOccurrence(rows, 'gym', '2027-01-25')).toBeNull()
    expect(findOccurrence(rows, 'gym', '2027-01-05')).toBeNull()
    expect(findOccurrence(rows, 'nope', '2027-01-04')).toBeNull()
  })
})

describe('projects without a calendar', () => {
  const move: CalendarEvent = {
    ...trip,
    id: 'move',
    calendarId: null,
    title: 'Trasloco',
    isProject: true,
  }
  const withMove: CalendarRows = { ...rows, events: [gym, trip, move] }

  it('never appear in the views', () => {
    const list = occurrencesBetween(withMove, [], '2027-01-11', '2027-01-11')
    expect(list.map((o) => o.event.id)).not.toContain('move')
  })

  it('open on their page: no calendar, gray unless they have a color', () => {
    const found = findOccurrence(withMove, 'move', '2027-01-11')
    expect(found?.calendar).toBeNull()
    expect(found?.color).toBe(NO_CALENDAR_COLOR)
    const colored = findOccurrence(
      { ...rows, events: [{ ...move, color: '#dc2626' }] },
      'move',
      '2027-01-11',
    )
    expect(colored?.color).toBe('#dc2626')
  })
})

describe('format', () => {
  it('writes days, months and ranges in Italian', () => {
    expect(dayTitle('2027-03-15', 2027)).toBe('lunedì 15 marzo')
    expect(dayTitle('2027-03-15', 2026)).toBe('lunedì 15 marzo 2027')
    expect(shortDay('2027-03-15')).toBe('lun 15 mar')
    expect(monthTitle('2027-03-15')).toBe('marzo 2027')
    expect(rangeTitle('2027-03-15', '2027-03-21')).toBe('15–21 mar 2027')
    expect(rangeTitle('2027-03-29', '2027-04-04')).toBe('29 mar – 4 apr 2027')
    expect(rangeTitle('2026-12-28', '2027-01-03')).toBe(
      '28 dic 2026 – 3 gen 2027',
    )
  })

  it('names today, tomorrow and yesterday', () => {
    const today = '2027-03-15'
    expect(relativeDay(today, today, 2027)).toBe('Oggi, lunedì 15 marzo')
    expect(relativeDay('2027-03-16', today, 2027)).toBe(
      'Domani, martedì 16 marzo',
    )
    expect(relativeDay('2027-03-14', today, 2027)).toBe(
      'Ieri, domenica 14 marzo',
    )
    expect(relativeDay('2027-03-20', today, 2027)).toBe('sabato 20 marzo')
  })

  it('shows the time of an occurrence on each of its days', () => {
    const [first] = occurrencesBetween(rows, [], '2027-01-04', '2027-01-04')
    expect(timeOnDay(first!, '2027-01-04')).toBe('09:00–10:00')
    expect(occurrenceSpan(first!)).toBe('lun 4 gen, 09:00–10:00')

    const night: CalendarRows = {
      ...rows,
      events: [
        {
          ...gym,
          id: 'night',
          rrule: null,
          rdates: null,
          wasteTypeId: null,
          timing: {
            allDay: false,
            startAt: '2027-01-04T21:00:00.000Z',
            endAt: '2027-01-05T07:00:00.000Z',
            timezone: 'Europe/Rome',
          },
        },
      ],
    }
    const [shift] = occurrencesBetween(night, [], '2027-01-04', '2027-01-05')
    expect(timeOnDay(shift!, '2027-01-04')).toBe('dalle 22:00')
    expect(timeOnDay(shift!, '2027-01-05')).toBe('fino alle 08:00')
    expect(occurrenceSpan(shift!)).toBe('da lun 4 gen 22:00 a mar 5 gen 08:00')

    const [away] = occurrencesBetween(
      rows,
      ['casa'],
      '2027-01-11',
      '2027-01-12',
    )
    expect(timeOnDay(away!, '2027-01-12')).toBe('Tutto il giorno')
    expect(occurrenceSpan(away!)).toBe('da lun 11 gen a mar 12 gen')
  })
})

describe('format: Italian, whatever the device time zone', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it.each(['UTC', 'Europe/Rome', 'America/New_York', 'Asia/Tokyo'])(
    'system clock in %s',
    (zone) => {
      vi.stubEnv('TZ', zone)
      // 23:30 UTC on Saturday 9 January is already Sunday 10 in Rome
      const late: CalendarRows = {
        ...rows,
        events: [
          {
            ...trip,
            id: 'late',
            timing: {
              allDay: false,
              startAt: '2027-01-09T23:30:00.000Z',
              endAt: '2027-01-10T00:15:00.000Z',
              timezone: 'Europe/Rome',
            },
          },
        ],
      }
      const [shown] = occurrencesBetween(late, [], '2027-01-10', '2027-01-10')
      expect(shown?.startDate).toBe('2027-01-10')
      expect(timeOnDay(shown!, '2027-01-10')).toBe('00:30–01:15')
      expect(occurrenceSpan(shown!)).toBe('dom 10 gen, 00:30–01:15')
      expect(dayTitle('2027-01-10', 2026)).toBe('domenica 10 gennaio 2027')
      expect(monthTitle('2027-08-01')).toBe('agosto 2027')
      expect(rangeTitle('2027-10-25', '2027-10-31')).toBe('25–31 ott 2027')
    },
  )
})
