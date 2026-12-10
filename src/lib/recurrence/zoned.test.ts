import { describe, expect, it } from 'vitest'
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
