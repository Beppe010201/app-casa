// Repetitions described in Italian, e.g. "Ogni 2 settimane, lun e gio, fino al
// 31 mar 2027", and the monthly choices offered for a start date.

import { dateParts, weekdayOf, type LocalDate } from './localDate.ts'
import {
  isLastDayOfMonth,
  isLastWeekdayOfMonth,
  parseRRule,
  weekOfMonth,
  type MonthlyMode,
} from './rule.ts'

export const WEEKDAY_SHORT = [
  'lun',
  'mar',
  'mer',
  'gio',
  'ven',
  'sab',
  'dom',
] as const
export const WEEKDAY_LONG = [
  'lunedì',
  'martedì',
  'mercoledì',
  'giovedì',
  'venerdì',
  'sabato',
  'domenica',
] as const
export const MONTH_LONG = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre',
] as const
export const MONTH_SHORT = [
  'gen',
  'feb',
  'mar',
  'apr',
  'mag',
  'giu',
  'lug',
  'ago',
  'set',
  'ott',
  'nov',
  'dic',
] as const

const ORDINAL = ['', 'primo', 'secondo', 'terzo', 'quarto'] as const

/** "a, b e c" */
export function joinItalian(items: readonly string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`
}

/** "31 mar 2027" */
export function shortDate(date: LocalDate): string {
  const { year, month, day } = dateParts(date)
  return `${day} ${MONTH_SHORT[month - 1]} ${year}`
}

function nthWeekday(nth: number, weekday: number): string {
  const name = WEEKDAY_LONG[weekday]
  // "ultima domenica", "il primo lunedì" / "la prima domenica"
  const feminine = weekday === 6
  if (nth === -1) return feminine ? `l'ultima ${name}` : `l'ultimo ${name}`
  const ordinal = ORDINAL[nth] ?? ''
  return feminine
    ? `la ${ordinal.slice(0, -1)}a ${name}`
    : `il ${ordinal} ${name}`
}

const EVERY: Record<string, [string, string]> = {
  daily: ['Ogni giorno', 'giorni'],
  weekly: ['Ogni settimana', 'settimane'],
  monthly: ['Ogni mese', 'mesi'],
  yearly: ['Ogni anno', 'anni'],
}

/** Description of a stored rule, for an event starting on `start`. */
export function describeRRule(text: string, start: LocalDate): string {
  const parts = parseRRule(text)
  if (!parts) return 'Si ripete'
  const [one, many] = EVERY[parts.frequency] ?? ['Si ripete', '']
  const pieces = [parts.interval > 1 ? `Ogni ${parts.interval} ${many}` : one]
  const { month, day } = dateParts(start)

  switch (parts.frequency) {
    case 'weekly': {
      const days = parts.byDay?.map((d) => d.weekday) ?? [weekdayOf(start)]
      pieces.push(joinItalian(days.map((d) => WEEKDAY_SHORT[d] ?? '')))
      break
    }
    case 'monthly': {
      const byDay = parts.byDay?.[0]
      if (parts.byMonthDay === -1) pieces.push("l'ultimo giorno")
      else if (byDay?.nth !== undefined)
        pieces.push(nthWeekday(byDay.nth, byDay.weekday))
      else pieces.push(`il giorno ${parts.byMonthDay ?? day}`)
      break
    }
    case 'yearly': {
      const m = parts.byMonth ?? month
      pieces.push(`il ${parts.byMonthDay ?? day} ${MONTH_LONG[m - 1]}`)
      break
    }
    case 'daily':
      break
  }

  if (parts.count !== undefined) {
    pieces.push(parts.count === 1 ? '1 volta' : `${parts.count} volte`)
  }
  if (parts.until !== undefined)
    pieces.push(`fino al ${shortDate(parts.until)}`)
  return pieces.join(', ')
}

export interface MonthlyChoice {
  mode: MonthlyMode
  label: string
}

/** Monthly choices that make sense for the start date, in this order. */
export function monthlyChoices(start: LocalDate): MonthlyChoice[] {
  const { day } = dateParts(start)
  const weekday = weekdayOf(start)
  const nth = weekOfMonth(start)
  const choices: MonthlyChoice[] = [{ mode: 'day', label: `il giorno ${day}` }]
  if (nth <= 4)
    choices.push({ mode: 'weekday', label: nthWeekday(nth, weekday) })
  if (isLastWeekdayOfMonth(start)) {
    choices.push({ mode: 'last-weekday', label: nthWeekday(-1, weekday) })
  }
  if (isLastDayOfMonth(start))
    choices.push({ mode: 'last-day', label: "l'ultimo giorno" })
  return choices
}
