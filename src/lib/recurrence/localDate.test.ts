import { describe, expect, it } from 'vitest'
import {
  addDays,
  addMonths,
  daysBetween,
  endOfMonth,
  isLocalDate,
  isLocalTime,
  startOfMonth,
  startOfWeek,
  weekdayOf,
} from './localDate.ts'

describe('localDate', () => {
  it('recognises existing days only', () => {
    expect(isLocalDate('2028-02-29')).toBe(true)
    expect(isLocalDate('2027-02-29')).toBe(false)
    expect(isLocalDate('2027-04-31')).toBe(false)
    expect(isLocalDate('2027-13-01')).toBe(false)
    expect(isLocalDate('27-01-01')).toBe(false)
  })

  it('recognises wall-clock times', () => {
    expect(isLocalTime('00:00')).toBe(true)
    expect(isLocalTime('23:59')).toBe(true)
    expect(isLocalTime('24:00')).toBe(false)
    expect(isLocalTime('9:00')).toBe(false)
  })

  it('adds days across the clock change and the end of the year', () => {
    expect(addDays('2027-03-27', 1)).toBe('2027-03-28')
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29')
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01')
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2)
    expect(daysBetween('2027-03-29', '2027-03-27')).toBe(-2)
  })

  it('weekdays start on Monday', () => {
    expect(weekdayOf('2027-01-04')).toBe(0) // Monday
    expect(weekdayOf('2027-01-10')).toBe(6) // Sunday
    expect(startOfWeek('2027-01-10')).toBe('2027-01-04')
    expect(startOfWeek('2027-01-04')).toBe('2027-01-04')
  })

  it('months: first and last day, and adding months to the 31st', () => {
    expect(startOfMonth('2027-02-17')).toBe('2027-02-01')
    expect(endOfMonth('2027-02-17')).toBe('2027-02-28')
    expect(endOfMonth('2028-02-17')).toBe('2028-02-29')
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonths('2027-12-15', 1)).toBe('2028-01-15')
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-15')
  })
})
