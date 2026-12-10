import { describe, expect, it } from 'vitest'
import {
  buildRRule,
  parseRRule,
  repeatFromRRule,
  withEnd,
  type Repeat,
} from './rule.ts'

const base: Repeat = {
  frequency: 'daily',
  interval: 1,
  weekdays: [],
  monthlyMode: 'day',
  end: { kind: 'never' },
}

// The database accepts only this shape (migration calendars)
const DB_SHAPE =
  /^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;(INTERVAL|COUNT|UNTIL|BYDAY|BYMONTHDAY|BYMONTH|BYSETPOS|WKST)=[0-9A-Z,+-]+)*$/

describe('buildRRule', () => {
  it('daily, every n days', () => {
    expect(buildRRule(base, '2027-01-04')).toBe('FREQ=DAILY')
    expect(buildRRule({ ...base, interval: 3 }, '2027-01-04')).toBe(
      'FREQ=DAILY;INTERVAL=3',
    )
  })

  it('weekly: chosen days in order, or the start day', () => {
    expect(
      buildRRule(
        { ...base, frequency: 'weekly', interval: 2, weekdays: [3, 0, 3] },
        '2027-01-04',
      ),
    ).toBe('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH')
    expect(buildRRule({ ...base, frequency: 'weekly' }, '2027-01-06')).toBe(
      'FREQ=WEEKLY;BYDAY=WE',
    )
  })

  it('monthly: same day, nth weekday, last weekday, last day', () => {
    const monthly = { ...base, frequency: 'monthly' as const }
    expect(buildRRule(monthly, '2027-01-15')).toBe('FREQ=MONTHLY;BYMONTHDAY=15')
    // 12 Jan 2027 is the 2nd Tuesday
    expect(
      buildRRule({ ...monthly, monthlyMode: 'weekday' }, '2027-01-12'),
    ).toBe('FREQ=MONTHLY;BYDAY=2TU')
    // 29 Jan 2027 is the 5th (and last) Friday: "5th" becomes "last"
    expect(
      buildRRule({ ...monthly, monthlyMode: 'weekday' }, '2027-01-29'),
    ).toBe('FREQ=MONTHLY;BYDAY=-1FR')
    expect(
      buildRRule({ ...monthly, monthlyMode: 'last-weekday' }, '2027-01-29'),
    ).toBe('FREQ=MONTHLY;BYDAY=-1FR')
    expect(
      buildRRule({ ...monthly, monthlyMode: 'last-day' }, '2027-01-31'),
    ).toBe('FREQ=MONTHLY;BYMONTHDAY=-1')
  })

  it('yearly on the start day', () => {
    expect(buildRRule({ ...base, frequency: 'yearly' }, '2028-02-29')).toBe(
      'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29',
    )
  })

  it('ends after n times or on a day', () => {
    expect(
      buildRRule({ ...base, end: { kind: 'count', count: 10 } }, '2027-01-04'),
    ).toBe('FREQ=DAILY;COUNT=10')
    expect(
      buildRRule(
        { ...base, end: { kind: 'until', date: '2027-03-31' } },
        '2027-01-04',
      ),
    ).toBe('FREQ=DAILY;UNTIL=20270331')
  })

  it('every rule built has the shape the database accepts', () => {
    const rules = [
      buildRRule(
        { ...base, frequency: 'weekly', weekdays: [0, 1, 2, 3, 4, 5, 6] },
        '2027-01-04',
      ),
      buildRRule(
        { ...base, frequency: 'monthly', monthlyMode: 'weekday' },
        '2027-01-29',
      ),
      buildRRule(
        { ...base, frequency: 'yearly', end: { kind: 'count', count: 999 } },
        '2027-01-04',
      ),
    ]
    for (const rule of rules) expect(rule).toMatch(DB_SHAPE)
  })
})

describe('parseRRule', () => {
  it('reads back what buildRRule writes', () => {
    expect(
      parseRRule('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH;UNTIL=20270331'),
    ).toEqual({
      frequency: 'weekly',
      interval: 2,
      byDay: [{ weekday: 0 }, { weekday: 3 }],
      until: '2027-03-31',
    })
    expect(parseRRule('FREQ=MONTHLY;BYDAY=-1FR;COUNT=5')).toEqual({
      frequency: 'monthly',
      interval: 1,
      byDay: [{ weekday: 4, nth: -1 }],
      count: 5,
    })
  })

  it('refuses rules this app does not write', () => {
    for (const text of [
      '',
      'FREQ=HOURLY',
      'FREQ=DAILY;INTERVAL=0',
      'FREQ=DAILY;INTERVAL=100',
      'FREQ=DAILY;COUNT=2;UNTIL=20270101',
      'FREQ=DAILY;UNTIL=20270230',
      'FREQ=DAILY;FREQ=WEEKLY',
      'FREQ=MONTHLY;BYDAY=5MO',
      'FREQ=DAILY;BYHOUR=9',
      'FREQ=DAILY;INTERVAL',
    ]) {
      expect(parseRRule(text), text).toBeNull()
    }
  })
})

describe('repeatFromRRule', () => {
  it('gives back the form options', () => {
    const cases: [Repeat, string][] = [
      [
        { ...base, frequency: 'weekly', interval: 2, weekdays: [0, 3] },
        '2027-01-04',
      ],
      [{ ...base, frequency: 'monthly', monthlyMode: 'weekday' }, '2027-01-12'],
      [
        { ...base, frequency: 'monthly', monthlyMode: 'last-weekday' },
        '2027-01-29',
      ],
      [
        { ...base, frequency: 'monthly', monthlyMode: 'last-day' },
        '2027-01-31',
      ],
      [
        {
          ...base,
          frequency: 'yearly',
          end: { kind: 'until', date: '2030-01-01' },
        },
        '2027-01-04',
      ],
      [{ ...base, end: { kind: 'count', count: 7 } }, '2027-01-04'],
    ]
    for (const [repeat, start] of cases) {
      expect(repeatFromRRule(buildRRule(repeat, start))).toEqual(repeat)
    }
  })
})

describe('withEnd', () => {
  it('replaces the end', () => {
    expect(
      withEnd('FREQ=DAILY;COUNT=10', { kind: 'until', date: '2027-02-01' }),
    ).toBe('FREQ=DAILY;UNTIL=20270201')
    expect(withEnd('FREQ=DAILY;UNTIL=20270201', { kind: 'never' })).toBe(
      'FREQ=DAILY',
    )
  })
})
