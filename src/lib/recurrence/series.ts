// "This and the following": a series is split in two on an occurrence.
// The old series ends the day before, the new one starts on that occurrence.
// The past (occurrences, "done", exceptions) stays with the old series.

import { countBefore, type SeriesInput } from './expand.ts'
import { addDays, type LocalDate } from './localDate.ts'
import { parseRRule, withEnd } from './rule.ts'

export interface SeriesSplit {
  /** Rule of the old series, or null: nothing before, the whole series changes */
  before: string | null
  /** Rule of the series from `key` on (COUNT reduced by the ones already past) */
  after: string
}

export function splitSeries(series: SeriesInput, key: LocalDate): SeriesSplit {
  const parts = series.rrule ? parseRRule(series.rrule) : null
  if (!series.rrule || !parts) throw new Error('Not a repeating event')

  const past = countBefore(series, key)
  const before =
    past === 0
      ? null
      : withEnd(series.rrule, { kind: 'until', date: addDays(key, -1) })
  const after =
    parts.count !== undefined
      ? withEnd(series.rrule, {
          kind: 'count',
          count: Math.max(1, parts.count - past),
        })
      : series.rrule
  return { before, after }
}
