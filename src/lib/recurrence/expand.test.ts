import { describe, expect, it } from 'vitest'
import {
  compareOccurrences,
  countBefore,
  expandSeries,
  hasOccurrenceOn,
  seriesLastDate,
  firstOccurrenceKey,
  seriesStartDate,
  type SeriesInput,
} from './expand.ts'
import { zonedToInstant } from './zoned.ts'

const at = (date: string, time: string) =>
  zonedToInstant(date, time).toISOString()

function timed(
  start: [string, string],
  end: [string, string],
  rrule: string | null = null,
): SeriesInput {
  return {
    id: 'ev',
    timing: {
      allDay: false,
      startAt: at(...start),
      endAt: at(...end),
      timezone: 'Europe/Rome',
    },
    rrule,
  }
}

function allDay(
  startDate: string,
  endDate: string,
  rrule: string | null = null,
): SeriesInput {
  return { id: 'ev', timing: { allDay: true, startDate, endDate }, rrule }
}

const keys = (series: SeriesInput, from: string, to: string) =>
  expandSeries(series, [], from, to).map((o) => o.key)

describe('expandSeries: single events', () => {
  it('a single event appears once, on its day', () => {
    const series = timed(['2027-01-15', '09:00'], ['2027-01-15', '10:00'])
    expect(keys(series, '2027-01-01', '2027-01-31')).toEqual(['2027-01-15'])
    expect(keys(series, '2027-02-01', '2027-02-28')).toEqual([])
  })

  it('an event over several days appears in every range it touches', () => {
    const series = allDay('2027-01-30', '2027-02-02')
    expect(keys(series, '2027-02-01', '2027-02-28')).toEqual(['2027-01-30'])
    const [occurrence] = expandSeries(series, [], '2027-02-01', '2027-02-28')
    expect(occurrence).toMatchObject({
      startDate: '2027-01-30',
      endDate: '2027-02-02',
    })
  })

  it('an event ending at midnight does not touch the next day', () => {
    const series = timed(['2027-01-15', '22:00'], ['2027-01-16', '00:00'])
    expect(keys(series, '2027-01-16', '2027-01-16')).toEqual([])
  })
})

describe('expandSeries: clock change (Europe/Rome)', () => {
  it('daily at 09:00 stays at 09:00 across the last Sunday of March', () => {
    const series = timed(
      ['2027-03-27', '09:00'],
      ['2027-03-27', '10:00'],
      'FREQ=DAILY',
    )
    const occurrences = expandSeries(series, [], '2027-03-27', '2027-03-29')
    expect(occurrences.map((o) => o.startAt?.toISOString())).toEqual([
      '2027-03-27T08:00:00.000Z', // UTC+1
      '2027-03-28T07:00:00.000Z', // UTC+2 from that night
      '2027-03-29T07:00:00.000Z',
    ])
    expect(
      occurrences.map((o) => o.endAt!.getTime() - o.startAt!.getTime()),
    ).toEqual([3_600_000, 3_600_000, 3_600_000])
  })

  it('daily at 09:00 stays at 09:00 across the last Sunday of October', () => {
    const series = timed(
      ['2027-10-30', '09:00'],
      ['2027-10-30', '10:00'],
      'FREQ=DAILY',
    )
    const occurrences = expandSeries(series, [], '2027-10-30', '2027-11-01')
    expect(occurrences.map((o) => o.startAt?.toISOString())).toEqual([
      '2027-10-30T07:00:00.000Z',
      '2027-10-31T08:00:00.000Z',
      '2027-11-01T08:00:00.000Z',
    ])
  })

  it('daily at 02:30: on the March night it moves to 03:30, the next day back to 02:30', () => {
    const series = timed(
      ['2027-03-27', '02:30'],
      ['2027-03-27', '03:00'],
      'FREQ=DAILY',
    )
    const occurrences = expandSeries(series, [], '2027-03-27', '2027-03-29')
    expect(occurrences.map((o) => o.key)).toEqual([
      '2027-03-27',
      '2027-03-28',
      '2027-03-29',
    ])
    expect(occurrences.map((o) => o.startAt?.toISOString())).toEqual([
      '2027-03-27T01:30:00.000Z',
      '2027-03-28T01:30:00.000Z', // 03:30 summer time
      '2027-03-29T00:30:00.000Z',
    ])
  })

  it('daily at 02:30: on the October night it happens once (the first 02:30)', () => {
    const series = timed(
      ['2027-10-30', '02:30'],
      ['2027-10-30', '03:00'],
      'FREQ=DAILY',
    )
    const occurrences = expandSeries(series, [], '2027-10-31', '2027-10-31')
    expect(occurrences.map((o) => o.startAt?.toISOString())).toEqual([
      '2027-10-31T00:30:00.000Z',
    ])
  })

  it('all-day events ignore the clock change', () => {
    const series = allDay('2027-03-26', '2027-03-26', 'FREQ=DAILY')
    expect(keys(series, '2027-03-27', '2027-03-29')).toEqual([
      '2027-03-27',
      '2027-03-28',
      '2027-03-29',
    ])
  })
})

describe('expandSeries: rules', () => {
  it('monthly on the 31st skips months without a 31st', () => {
    const series = allDay(
      '2027-01-31',
      '2027-01-31',
      'FREQ=MONTHLY;BYMONTHDAY=31',
    )
    expect(keys(series, '2027-01-01', '2027-06-30')).toEqual([
      '2027-01-31',
      '2027-03-31',
      '2027-05-31',
    ])
  })

  it('monthly on the last day', () => {
    const series = allDay(
      '2027-01-31',
      '2027-01-31',
      'FREQ=MONTHLY;BYMONTHDAY=-1',
    )
    expect(keys(series, '2027-01-01', '2027-04-30')).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ])
  })

  it('yearly on 29 February: only leap years', () => {
    const series = allDay(
      '2028-02-29',
      '2028-02-29',
      'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29',
    )
    expect(keys(series, '2028-01-01', '2032-12-31')).toEqual([
      '2028-02-29',
      '2032-02-29',
    ])
  })

  it('last Friday of the month', () => {
    const series = timed(
      ['2027-01-29', '18:00'],
      ['2027-01-29', '19:00'],
      'FREQ=MONTHLY;BYDAY=-1FR',
    )
    expect(keys(series, '2027-01-01', '2027-04-30')).toEqual([
      '2027-01-29',
      '2027-02-26',
      '2027-03-26',
      '2027-04-30',
    ])
  })

  it('every 2 weeks on Monday and Thursday', () => {
    const series = allDay(
      '2027-01-04',
      '2027-01-04',
      'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH',
    )
    expect(keys(series, '2027-01-01', '2027-01-31')).toEqual([
      '2027-01-04',
      '2027-01-07',
      '2027-01-18',
      '2027-01-21',
    ])
  })

  it('ends on a day (included, whatever the time)', () => {
    const series = timed(
      ['2027-01-01', '21:00'],
      ['2027-01-01', '22:00'],
      'FREQ=DAILY;UNTIL=20270103',
    )
    expect(keys(series, '2027-01-01', '2027-01-31')).toEqual([
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ])
    expect(seriesLastDate(series)).toBe('2027-01-03')
  })

  it('ends after n times, also when the range starts later', () => {
    const series = allDay(
      '2027-01-01',
      '2027-01-01',
      'FREQ=WEEKLY;BYDAY=FR;COUNT=3',
    )
    expect(keys(series, '2027-01-10', '2027-03-31')).toEqual(['2027-01-15'])
    expect(seriesLastDate(series)).toBe('2027-01-15')
    expect(
      seriesLastDate(allDay('2027-01-01', '2027-01-01', 'FREQ=DAILY')),
    ).toBeNull()
  })

  it('a repeating event over several days shows the one still going on', () => {
    const series = allDay('2027-01-01', '2027-01-03', 'FREQ=WEEKLY;BYDAY=FR')
    expect(keys(series, '2027-01-10', '2027-01-10')).toEqual(['2027-01-08'])
  })
})

describe('expandSeries: exceptions', () => {
  const weekly = allDay('2027-01-04', '2027-01-04', 'FREQ=WEEKLY;BYDAY=MO')

  it('a cancelled occurrence disappears', () => {
    const result = expandSeries(
      weekly,
      [{ occurrenceKey: '2027-01-11', action: 'cancelled' }],
      '2027-01-01',
      '2027-01-31',
    )
    expect(result.map((o) => o.key)).toEqual([
      '2027-01-04',
      '2027-01-18',
      '2027-01-25',
    ])
  })

  it('a moved occurrence appears at its new day, keeping its key', () => {
    const result = expandSeries(
      weekly,
      [
        {
          occurrenceKey: '2027-01-11',
          action: 'moved',
          timing: {
            allDay: true,
            startDate: '2027-01-13',
            endDate: '2027-01-13',
          },
        },
      ],
      '2027-01-10',
      '2027-01-16',
    )
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({
      key: '2027-01-11',
      startDate: '2027-01-13',
      moved: true,
    })
  })

  it('moved into the range from outside, and out of the range', () => {
    const moved = {
      occurrenceKey: '2027-01-11',
      action: 'moved' as const,
      timing: {
        allDay: true as const,
        startDate: '2027-02-03',
        endDate: '2027-02-03',
      },
    }
    expect(
      expandSeries(weekly, [moved], '2027-02-01', '2027-02-07').map(
        (o) => o.key,
      ),
    ).toEqual(['2027-02-01', '2027-01-11'])
    expect(expandSeries(weekly, [moved], '2027-01-10', '2027-01-16')).toEqual(
      [],
    )
  })

  it('an exception on a day without an occurrence is ignored', () => {
    const moved = {
      occurrenceKey: '2027-01-12',
      action: 'moved' as const,
      timing: {
        allDay: true as const,
        startDate: '2027-01-13',
        endDate: '2027-01-13',
      },
    }
    expect(
      expandSeries(weekly, [moved], '2027-01-10', '2027-01-16').map(
        (o) => o.key,
      ),
    ).toEqual(['2027-01-11'])
  })

  it('a timed occurrence moved to another time', () => {
    const series = timed(
      ['2027-01-04', '09:00'],
      ['2027-01-04', '10:00'],
      'FREQ=DAILY',
    )
    const result = expandSeries(
      series,
      [
        {
          occurrenceKey: '2027-01-05',
          action: 'moved',
          timing: {
            allDay: false,
            startAt: at('2027-01-05', '15:00'),
            endAt: at('2027-01-05', '16:30'),
            timezone: 'Europe/Rome',
          },
        },
      ],
      '2027-01-05',
      '2027-01-05',
    )
    expect(result).toHaveLength(1)
    expect(result[0]?.startAt?.toISOString()).toBe('2027-01-05T14:00:00.000Z')
  })
})

describe('order and helpers', () => {
  it('on the same day: all-day first, then by time', () => {
    const a = {
      ...timed(['2027-01-04', '18:00'], ['2027-01-04', '19:00']),
      id: 'a',
    }
    const b = { ...allDay('2027-01-04', '2027-01-04'), id: 'b' }
    const c = {
      ...timed(['2027-01-04', '08:00'], ['2027-01-04', '09:00']),
      id: 'c',
    }
    const all = [a, b, c].flatMap((s) =>
      expandSeries(s, [], '2027-01-04', '2027-01-04'),
    )
    expect(all.sort(compareOccurrences).map((o) => o.eventId)).toEqual([
      'b',
      'c',
      'a',
    ])
  })

  it('hasOccurrenceOn and countBefore', () => {
    const series = allDay('2027-01-04', '2027-01-04', 'FREQ=WEEKLY;BYDAY=MO')
    expect(hasOccurrenceOn(series, '2027-01-11')).toBe(true)
    expect(hasOccurrenceOn(series, '2027-01-12')).toBe(false)
    expect(countBefore(series, '2027-01-04')).toBe(0)
    expect(countBefore(series, '2027-01-18')).toBe(2)
    const timedSeries = timed(
      ['2027-01-04', '09:00'],
      ['2027-01-04', '10:00'],
      'FREQ=DAILY',
    )
    expect(countBefore(timedSeries, '2027-01-06')).toBe(2)
  })
})

describe('expandSeries: chosen dates (RDATE)', () => {
  const dates = ['2027-01-05', '2027-01-19', '2027-03-30']

  it('without a rule: only the chosen dates, all day', () => {
    const series = { ...allDay('2027-01-05', '2027-01-05'), rdates: dates }
    expect(keys(series, '2027-01-01', '2027-12-31')).toEqual(dates)
    expect(keys(series, '2027-01-06', '2027-01-31')).toEqual(['2027-01-19'])
    expect(seriesStartDate(series)).toBe('2027-01-05')
    expect(seriesLastDate(series)).toBe('2027-03-30')
  })

  it('timed: same wall-clock time on each date, also after the clock change', () => {
    const series = {
      ...timed(['2027-01-05', '06:00'], ['2027-01-05', '07:00']),
      rdates: dates,
    }
    const list = expandSeries(series, [], '2027-01-01', '2027-12-31')
    expect(list.map((o) => o.startAt!.toISOString())).toEqual([
      '2027-01-05T05:00:00.000Z',
      '2027-01-19T05:00:00.000Z',
      // 30 March: summer time, 06:00 in Rome is 04:00 UTC
      '2027-03-30T04:00:00.000Z',
    ])
  })

  it('exceptions apply to chosen dates too', () => {
    const series = { ...allDay('2027-01-05', '2027-01-05'), rdates: dates }
    const list = expandSeries(
      series,
      [
        { occurrenceKey: '2027-01-19', action: 'cancelled' },
        {
          occurrenceKey: '2027-03-30',
          action: 'moved',
          timing: {
            allDay: true,
            startDate: '2027-03-31',
            endDate: '2027-03-31',
          },
        },
      ],
      '2027-01-01',
      '2027-12-31',
    )
    expect(list.map((o) => [o.key, o.startDate, o.moved])).toEqual([
      ['2027-01-05', '2027-01-05', false],
      ['2027-03-30', '2027-03-31', true],
    ])
  })

  it('with a rule: the rule days and the chosen ones, each day once', () => {
    const series = {
      ...allDay('2027-01-04', '2027-01-04', 'FREQ=WEEKLY;BYDAY=MO;COUNT=3'),
      rdates: ['2027-01-11', '2027-01-13', '2027-02-10'],
    }
    expect(keys(series, '2027-01-01', '2027-12-31')).toEqual([
      '2027-01-04',
      '2027-01-11',
      '2027-01-13',
      '2027-01-18',
      '2027-02-10',
    ])
    expect(countBefore(series, '2027-01-18')).toBe(3)
    expect(seriesLastDate(series)).toBe('2027-02-10')
    expect(hasOccurrenceOn(series, '2027-01-13')).toBe(true)
  })
})

describe('firstOccurrenceKey', () => {
  const sunday = {
    id: 'ev',
    timing: { allDay: true, startDate: '2026-12-13', endDate: '2026-12-13' },
  } as const

  it('a series starting on a day that is not one of its days: the first real one', () => {
    expect(
      firstOccurrenceKey({ ...sunday, rrule: 'FREQ=WEEKLY;BYDAY=TU' }),
    ).toBe('2026-12-15')
  })

  it('the start day when it is an occurrence; the first chosen date', () => {
    expect(firstOccurrenceKey({ ...sunday, rrule: 'FREQ=DAILY' })).toBe(
      '2026-12-13',
    )
    expect(
      firstOccurrenceKey({
        ...sunday,
        rrule: null,
        rdates: ['2027-01-07', '2027-02-04'],
      }),
    ).toBe('2027-01-07')
    expect(firstOccurrenceKey({ ...sunday, rrule: null })).toBe('2026-12-13')
  })

  it('a rare series far away: still found', () => {
    expect(
      firstOccurrenceKey({
        ...sunday,
        rrule: 'FREQ=YEARLY;BYMONTH=11;BYMONTHDAY=30',
      }),
    ).toBe('2027-11-30')
  })
})
