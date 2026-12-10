import { describe, expect, it } from 'vitest'
import { expandSeries, type SeriesInput } from './expand.ts'
import { splitSeries } from './series.ts'

function weekly(rrule: string): SeriesInput {
  return {
    id: 'ev',
    timing: { allDay: true, startDate: '2027-01-04', endDate: '2027-01-04' },
    rrule,
  }
}

describe('splitSeries ("questo e i successivi")', () => {
  it('the old series ends the day before, the new one keeps the rule', () => {
    expect(splitSeries(weekly('FREQ=WEEKLY;BYDAY=MO'), '2027-01-18')).toEqual({
      before: 'FREQ=WEEKLY;BYDAY=MO;UNTIL=20270117',
      after: 'FREQ=WEEKLY;BYDAY=MO',
    })
  })

  it('with an end date, the new series keeps it', () => {
    expect(
      splitSeries(weekly('FREQ=WEEKLY;BYDAY=MO;UNTIL=20270331'), '2027-01-18')
        .after,
    ).toBe('FREQ=WEEKLY;BYDAY=MO;UNTIL=20270331')
  })

  it('with a number of times, the new series gets the ones left', () => {
    const split = splitSeries(
      weekly('FREQ=WEEKLY;BYDAY=MO;COUNT=5'),
      '2027-01-18',
    )
    expect(split).toEqual({
      before: 'FREQ=WEEKLY;BYDAY=MO;UNTIL=20270117',
      after: 'FREQ=WEEKLY;BYDAY=MO;COUNT=3',
    })
    // Together the two halves give the same 5 days as before
    const old = { ...weekly(split.before!), id: 'old' }
    const next: SeriesInput = {
      id: 'new',
      timing: { allDay: true, startDate: '2027-01-18', endDate: '2027-01-18' },
      rrule: split.after,
    }
    const days = [old, next].flatMap((s) =>
      expandSeries(s, [], '2027-01-01', '2027-12-31').map((o) => o.key),
    )
    expect(days).toEqual([
      '2027-01-04',
      '2027-01-11',
      '2027-01-18',
      '2027-01-25',
      '2027-02-01',
    ])
  })

  it('on the first occurrence nothing is left before', () => {
    expect(
      splitSeries(weekly('FREQ=WEEKLY;BYDAY=MO'), '2027-01-04').before,
    ).toBeNull()
  })

  it('refuses an event that does not repeat', () => {
    expect(() =>
      splitSeries(
        { ...weekly('FREQ=WEEKLY;BYDAY=MO'), rrule: null },
        '2027-01-04',
      ),
    ).toThrow()
  })
})
