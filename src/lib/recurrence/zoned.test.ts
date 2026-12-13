import { afterEach, describe, expect, it, vi } from 'vitest'
import { instantToZoned, todayIn, zonedToInstant } from './zoned.ts'

describe('zoned (Europe/Rome)', () => {
  it('winter time is UTC+1, summer time UTC+2', () => {
    expect(zonedToInstant('2027-01-15', '09:00').toISOString()).toBe(
      '2027-01-15T08:00:00.000Z',
    )
    expect(zonedToInstant('2027-07-15', '09:00').toISOString()).toBe(
      '2027-07-15T07:00:00.000Z',
    )
  })

  it('last Sunday of March: 02:30 does not exist and becomes 03:30', () => {
    const instant = zonedToInstant('2027-03-28', '02:30')
    expect(instant.toISOString()).toBe('2027-03-28T01:30:00.000Z')
    expect(instantToZoned(instant)).toEqual({
      date: '2027-03-28',
      time: '03:30',
    })
  })

  it('last Sunday of October: 02:30 happens twice, the first one is used', () => {
    const instant = zonedToInstant('2027-10-31', '02:30')
    expect(instant.toISOString()).toBe('2027-10-31T00:30:00.000Z')
    // The second 02:30 (winter time) reads back as 02:30 too
    expect(instantToZoned('2027-10-31T01:30:00Z')).toEqual({
      date: '2027-10-31',
      time: '02:30',
    })
  })

  it('09:00 stays 09:00 on both clock-change days', () => {
    expect(zonedToInstant('2027-03-28', '09:00').toISOString()).toBe(
      '2027-03-28T07:00:00.000Z',
    )
    expect(zonedToInstant('2027-10-31', '09:00').toISOString()).toBe(
      '2027-10-31T08:00:00.000Z',
    )
  })

  it('local midnight is the previous day in UTC', () => {
    expect(zonedToInstant('2027-01-10', '00:00').toISOString()).toBe(
      '2027-01-09T23:00:00.000Z',
    )
    expect(instantToZoned('2027-01-09T23:30:00Z')).toEqual({
      date: '2027-01-10',
      time: '00:30',
    })
  })

  it("today is the household's day", () => {
    expect(todayIn('Europe/Rome', new Date('2027-01-09T23:30:00Z'))).toBe(
      '2027-01-10',
    )
  })
})

describe('zoned: other time zones', () => {
  it('New York: the March jump and the November repeat follow the same rules', () => {
    // 14 March 2027, 02:00-02:59 does not exist: 02:30 becomes 03:30 (EDT)
    expect(
      zonedToInstant('2027-03-14', '02:30', 'America/New_York').toISOString(),
    ).toBe('2027-03-14T07:30:00.000Z')
    // 7 November 2027, 01:00-01:59 happens twice: the first one (EDT)
    expect(
      zonedToInstant('2027-11-07', '01:30', 'America/New_York').toISOString(),
    ).toBe('2027-11-07T05:30:00.000Z')
  })

  it('the first and last minute of the Rome jump', () => {
    expect(zonedToInstant('2027-03-28', '01:59').toISOString()).toBe(
      '2027-03-28T00:59:00.000Z',
    )
    expect(zonedToInstant('2027-03-28', '02:00').toISOString()).toBe(
      '2027-03-28T01:00:00.000Z',
    )
    expect(zonedToInstant('2027-03-28', '03:00').toISOString()).toBe(
      '2027-03-28T01:00:00.000Z',
    )
    expect(zonedToInstant('2027-10-31', '03:00').toISOString()).toBe(
      '2027-10-31T02:00:00.000Z',
    )
  })
})

describe('zoned: independent of the device time zone', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it.each([
    ['UTC', 0],
    ['Europe/Rome', -60],
    ['America/New_York', 300],
    ['Asia/Tokyo', -540],
  ] as const)(
    'same results with the system clock in %s',
    (zone, winterOffset) => {
      vi.stubEnv('TZ', zone)
      // The system clock really changed zone (otherwise the test proves nothing)
      expect(new Date(Date.UTC(2027, 0, 15)).getTimezoneOffset()).toBe(
        winterOffset,
      )
      expect(zonedToInstant('2027-10-31', '02:30').toISOString()).toBe(
        '2027-10-31T00:30:00.000Z',
      )
      expect(zonedToInstant('2027-03-28', '02:30').toISOString()).toBe(
        '2027-03-28T01:30:00.000Z',
      )
      expect(instantToZoned('2027-10-31T01:30:00Z')).toEqual({
        date: '2027-10-31',
        time: '02:30',
      })
      expect(todayIn('Europe/Rome', new Date('2027-01-09T23:30:00Z'))).toBe(
        '2027-01-10',
      )
    },
  )
})
