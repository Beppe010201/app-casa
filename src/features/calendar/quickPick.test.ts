import { describe, expect, it } from 'vitest'
import { calendar } from './testing/fixtures.ts'
import { hiddenWithPick, visibleCalendars } from './quickPick.ts'

const calendars = [
  calendar({ id: 'a', position: 0 }),
  calendar({ id: 'b', position: 1 }),
  calendar({ id: 'c', position: 2 }),
]

describe('quick pick', () => {
  it('"Tutti": only the calendars hidden by the filter', () => {
    expect(hiddenWithPick(calendars, ['c'], null)).toEqual(['c'])
  })

  it('one calendar: all the others are left out', () => {
    expect(hiddenWithPick(calendars, ['c'], 'a')).toEqual(['b', 'c'])
  })

  it('a pick hidden by the filter or deleted counts as "Tutti"', () => {
    expect(hiddenWithPick(calendars, ['c'], 'c')).toEqual(['c'])
    expect(hiddenWithPick(calendars, [], 'gone')).toEqual([])
  })

  it('visible calendars are the ones the filter shows', () => {
    expect(visibleCalendars(calendars, ['b'])).toEqual(['a', 'c'])
  })
})
