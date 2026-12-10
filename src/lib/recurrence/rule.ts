// Repetition rules: the RFC 5545 subset the app offers, its text form (stored
// in events.rrule) and the options of the event form.
//
// Text form, without DTSTART (the start is the event's own):
//   FREQ=DAILY|WEEKLY|MONTHLY|YEARLY
//   INTERVAL=n            every n days/weeks/... (omitted when 1)
//   BYDAY=MO,TH           weekly: the days
//   BYDAY=2TU | -1FR      monthly: 2nd Tuesday | last Friday
//   BYMONTHDAY=15 | -1    monthly: day 15 | last day; yearly with BYMONTH
//   BYMONTH=3             yearly: the month
//   COUNT=n | UNTIL=YYYYMMDD   end: after n times | on that day (included)
//
// UNTIL is always a day (the series ends on that local day, whatever the
// time): a choice of the app, see docs/DECISIONI.md.

import {
  dateParts,
  daysInMonth,
  isLocalDate,
  weekdayOf,
  type LocalDate,
} from './localDate.ts'

export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly'

/** How a monthly rule picks the day, from the start date. */
export type MonthlyMode = 'day' | 'weekday' | 'last-weekday' | 'last-day'

export type RepeatEnd =
  | { kind: 'never' }
  | { kind: 'until'; date: LocalDate }
  | { kind: 'count'; count: number }

/** Options of the event form. */
export interface Repeat {
  frequency: Frequency
  interval: number
  /** Weekly only: Monday = 0 … Sunday = 6 */
  weekdays: number[]
  /** Monthly only */
  monthlyMode: MonthlyMode
  end: RepeatEnd
}

export const MAX_INTERVAL = 99
export const MAX_COUNT = 999

const DAY_CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const

const FREQUENCIES: Record<string, Frequency> = {
  DAILY: 'daily',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
  YEARLY: 'yearly',
}

/** A rule read from its text form, with concrete values. */
export interface RuleParts {
  frequency: Frequency
  interval: number
  count?: number
  until?: LocalDate
  /** nth: 1-4 or -1 (last); absent = every such day */
  byDay?: { weekday: number; nth?: number }[]
  byMonthDay?: number
  byMonth?: number
}

/** Which week of the month the day falls in (1-5). */
export function weekOfMonth(date: LocalDate): number {
  return Math.ceil(dateParts(date).day / 7)
}

/** True when the same weekday does not come again in the month. */
export function isLastWeekdayOfMonth(date: LocalDate): boolean {
  const { year, month, day } = dateParts(date)
  return day + 7 > daysInMonth(year, month)
}

export function isLastDayOfMonth(date: LocalDate): boolean {
  const { year, month, day } = dateParts(date)
  return day === daysInMonth(year, month)
}

/** Text form of the form's options, for an event starting on `start`. */
export function buildRRule(repeat: Repeat, start: LocalDate): string {
  const tokens = [`FREQ=${repeat.frequency.toUpperCase()}`]
  if (repeat.interval > 1) tokens.push(`INTERVAL=${repeat.interval}`)
  const { month, day } = dateParts(start)
  const startWeekday = weekdayOf(start)

  switch (repeat.frequency) {
    case 'daily':
      break
    case 'weekly': {
      const days = repeat.weekdays.length ? repeat.weekdays : [startWeekday]
      const sorted = [...new Set(days)].sort((a, b) => a - b)
      tokens.push(`BYDAY=${sorted.map((d) => DAY_CODES[d]).join(',')}`)
      break
    }
    case 'monthly':
      switch (repeat.monthlyMode) {
        case 'day':
          tokens.push(`BYMONTHDAY=${day}`)
          break
        case 'last-day':
          tokens.push('BYMONTHDAY=-1')
          break
        case 'weekday': {
          // A 5th weekday does not exist in every month: it becomes "last"
          const nth = weekOfMonth(start)
          tokens.push(`BYDAY=${nth > 4 ? -1 : nth}${DAY_CODES[startWeekday]}`)
          break
        }
        case 'last-weekday':
          tokens.push(`BYDAY=-1${DAY_CODES[startWeekday]}`)
          break
      }
      break
    case 'yearly':
      tokens.push(`BYMONTH=${month}`, `BYMONTHDAY=${day}`)
      break
  }

  if (repeat.end.kind === 'count') tokens.push(`COUNT=${repeat.end.count}`)
  if (repeat.end.kind === 'until')
    tokens.push(`UNTIL=${repeat.end.date.replaceAll('-', '')}`)
  return tokens.join(';')
}

function parsePositive(value: string, max: number): number | undefined {
  if (!/^\d{1,4}$/.test(value)) return undefined
  const n = Number(value)
  return n >= 1 && n <= max ? n : undefined
}

/** Reads the text form; null when it is not a rule this app writes. */
export function parseRRule(text: string): RuleParts | null {
  const tokens = text.split(';')
  const values = new Map<string, string>()
  for (const token of tokens) {
    const [key, value, extra] = token.split('=')
    if (!key || value === undefined || extra !== undefined || values.has(key))
      return null
    values.set(key, value)
  }

  const frequency = FREQUENCIES[values.get('FREQ') ?? '']
  if (!frequency) return null
  const parts: RuleParts = { frequency, interval: 1 }

  for (const [key, value] of values) {
    switch (key) {
      case 'FREQ':
        break
      case 'INTERVAL': {
        const n = parsePositive(value, MAX_INTERVAL)
        if (n === undefined) return null
        parts.interval = n
        break
      }
      case 'COUNT': {
        const n = parsePositive(value, MAX_COUNT)
        if (n === undefined) return null
        parts.count = n
        break
      }
      case 'UNTIL': {
        const match = /^(\d{4})(\d{2})(\d{2})$/.exec(value)
        if (!match) return null
        const date = `${match[1]}-${match[2]}-${match[3]}`
        if (!isLocalDate(date)) return null
        parts.until = date
        break
      }
      case 'BYDAY': {
        const days: { weekday: number; nth?: number }[] = []
        for (const item of value.split(',')) {
          const match = /^(-1|[1-4])?(MO|TU|WE|TH|FR|SA|SU)$/.exec(item)
          if (!match) return null
          const weekday = DAY_CODES.indexOf(
            match[2] as (typeof DAY_CODES)[number],
          )
          days.push(match[1] ? { weekday, nth: Number(match[1]) } : { weekday })
        }
        parts.byDay = days
        break
      }
      case 'BYMONTHDAY': {
        if (value === '-1') parts.byMonthDay = -1
        else {
          const n = parsePositive(value, 31)
          if (n === undefined) return null
          parts.byMonthDay = n
        }
        break
      }
      case 'BYMONTH': {
        const n = parsePositive(value, 12)
        if (n === undefined) return null
        parts.byMonth = n
        break
      }
      default:
        return null
    }
  }
  if (parts.count !== undefined && parts.until !== undefined) return null
  return parts
}

/** The form's options for a stored rule (to edit an event). */
export function repeatFromRRule(text: string): Repeat | null {
  const parts = parseRRule(text)
  if (!parts) return null
  const end: RepeatEnd =
    parts.count !== undefined
      ? { kind: 'count', count: parts.count }
      : parts.until !== undefined
        ? { kind: 'until', date: parts.until }
        : { kind: 'never' }

  let monthlyMode: MonthlyMode = 'day'
  if (parts.frequency === 'monthly') {
    if (parts.byMonthDay === -1) monthlyMode = 'last-day'
    else if (parts.byDay?.[0]?.nth === -1) monthlyMode = 'last-weekday'
    else if (parts.byDay?.[0]?.nth !== undefined) monthlyMode = 'weekday'
  }
  return {
    frequency: parts.frequency,
    interval: parts.interval,
    weekdays:
      parts.frequency === 'weekly'
        ? (parts.byDay ?? []).map((d) => d.weekday)
        : [],
    monthlyMode,
    end,
  }
}

/** Same rule with another end (used to split a series). */
export function withEnd(text: string, end: RepeatEnd): string {
  const kept = text
    .split(';')
    .filter(
      (token) => !token.startsWith('COUNT=') && !token.startsWith('UNTIL='),
    )
  if (end.kind === 'count') kept.push(`COUNT=${end.count}`)
  if (end.kind === 'until') kept.push(`UNTIL=${end.date.replaceAll('-', '')}`)
  return kept.join(';')
}
