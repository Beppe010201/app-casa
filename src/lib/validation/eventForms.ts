// Validation of the event form: from the texts typed by the person to the
// timing (days or exact instants in Europe/Rome) and the repetition rule.
// Same limits as the database CHECKs (migration calendars).

import type { Timing } from '@/lib/recurrence/expand.ts'
import {
  daysBetween,
  isLocalDate,
  isLocalTime,
  type LocalDate,
} from '@/lib/recurrence/localDate.ts'
import {
  buildRRule,
  MAX_COUNT,
  MAX_INTERVAL,
  type Frequency,
  type MonthlyMode,
  type Repeat,
  type RepeatEnd,
} from '@/lib/recurrence/rule.ts'
import { PALETTE } from '@/lib/palette.ts'
import { HOME_TIMEZONE, zonedToInstant } from '@/lib/recurrence/zoned.ts'
import { z } from '@/lib/zod.ts'

export const EVENT_TITLE_MAX_LENGTH = 100
export const EVENT_DESCRIPTION_MAX_LENGTH = 2000
/** Longest event, in days (database: at most 366). */
export const EVENT_MAX_DAYS = 366

/** What the event form holds: texts as typed, plus a few choices. */
export interface EventFormState {
  title: string
  calendarId: string
  /** A palette color, or '' for the color of the calendar. */
  color: string
  description: string
  allDay: boolean
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  frequency: 'none' | Frequency
  interval: string
  /** Weekly: Monday = 0 … Sunday = 6 */
  weekdays: number[]
  monthlyMode: MonthlyMode
  endKind: RepeatEnd['kind']
  until: string
  count: string
}

export interface EventFormValues {
  calendarId: string
  title: string
  /** null = the color of the calendar */
  color: string | null
  description: string | null
  timing: Timing
  /** null = no repetition */
  repeat: Repeat | null
  rrule: string | null
}

const positive = (max: number, message: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,4}$/, { error: message })
    .transform(Number)
    .refine((n) => n >= 1 && n <= max, { error: message })

const formSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, { error: 'Inserisci il titolo' })
      .max(EVENT_TITLE_MAX_LENGTH, {
        error: `Il titolo può avere al massimo ${EVENT_TITLE_MAX_LENGTH} caratteri`,
      }),
    calendarId: z.uuid({ error: 'Scegli un calendario' }),
    color: z
      .string()
      .refine(
        (value) =>
          value === '' || PALETTE.some((color) => color.value === value),
        { error: 'Scegli un colore' },
      )
      .transform((value) => (value === '' ? null : value)),
    description: z
      .string()
      .trim()
      .max(EVENT_DESCRIPTION_MAX_LENGTH, {
        error: `La descrizione può avere al massimo ${EVENT_DESCRIPTION_MAX_LENGTH} caratteri`,
      })
      .transform((value) => (value === '' ? null : value)),
    allDay: z.boolean(),
    startDate: z.string().refine(isLocalDate, { error: 'Data non valida' }),
    startTime: z.string(),
    endDate: z.string().refine(isLocalDate, { error: 'Data non valida' }),
    endTime: z.string(),
    frequency: z.enum(['none', 'daily', 'weekly', 'monthly', 'yearly']),
    interval: z.string(),
    weekdays: z.array(z.number().int().min(0).max(6)),
    monthlyMode: z.enum(['day', 'weekday', 'last-weekday', 'last-day']),
    endKind: z.enum(['never', 'until', 'count']),
    until: z.string(),
    count: z.string(),
  })
  .transform((form, ctx): EventFormValues => {
    const fail = (path: string, message: string) => {
      ctx.addIssue({ code: 'custom', path: [path], message })
      return z.NEVER
    }

    let timing: Timing
    if (form.allDay) {
      if (form.endDate < form.startDate) {
        return fail('endDate', 'La fine non può essere prima dell’inizio')
      }
      if (daysBetween(form.startDate, form.endDate) > EVENT_MAX_DAYS) {
        return fail('endDate', 'Un evento può durare al massimo un anno')
      }
      timing = {
        allDay: true,
        startDate: form.startDate,
        endDate: form.endDate,
      }
    } else {
      if (!isLocalTime(form.startTime))
        return fail('startTime', 'Ora non valida')
      if (!isLocalTime(form.endTime)) return fail('endTime', 'Ora non valida')
      const start = zonedToInstant(form.startDate, form.startTime)
      const end = zonedToInstant(form.endDate, form.endTime)
      if (end < start) {
        return fail('endTime', 'La fine non può essere prima dell’inizio')
      }
      if (end.getTime() - start.getTime() > EVENT_MAX_DAYS * 86_400_000) {
        return fail('endDate', 'Un evento può durare al massimo un anno')
      }
      timing = {
        allDay: false,
        startAt: start.toISOString(),
        endAt: end.toISOString(),
        timezone: HOME_TIMEZONE,
      }
    }

    if (form.frequency === 'none') {
      return {
        calendarId: form.calendarId,
        title: form.title,
        color: form.color,
        description: form.description,
        timing,
        repeat: null,
        rrule: null,
      }
    }

    const interval = positive(
      MAX_INTERVAL,
      `Scrivi un numero da 1 a ${MAX_INTERVAL}`,
    ).safeParse(form.interval)
    if (!interval.success) {
      return fail('interval', `Scrivi un numero da 1 a ${MAX_INTERVAL}`)
    }
    if (form.frequency === 'weekly' && form.weekdays.length === 0) {
      return fail('weekdays', 'Scegli almeno un giorno')
    }

    let end: RepeatEnd = { kind: 'never' }
    if (form.endKind === 'until') {
      if (!isLocalDate(form.until)) return fail('until', 'Data non valida')
      if (form.until < form.startDate) {
        return fail('until', 'La fine delle ripetizioni è prima dell’inizio')
      }
      end = { kind: 'until', date: form.until as LocalDate }
    }
    if (form.endKind === 'count') {
      const count = positive(
        MAX_COUNT,
        `Scrivi un numero da 1 a ${MAX_COUNT}`,
      ).safeParse(form.count)
      if (!count.success) {
        return fail('count', `Scrivi un numero da 1 a ${MAX_COUNT}`)
      }
      end = { kind: 'count', count: count.data }
    }

    const repeat: Repeat = {
      frequency: form.frequency,
      interval: interval.data,
      weekdays: form.frequency === 'weekly' ? form.weekdays : [],
      monthlyMode: form.monthlyMode,
      end,
    }
    return {
      calendarId: form.calendarId,
      title: form.title,
      color: form.color,
      description: form.description,
      timing,
      repeat,
      rrule: buildRRule(repeat, form.startDate),
    }
  })

/** Checks the form; the errors come one per field (fieldErrors). */
export function parseEventForm(form: EventFormState) {
  return formSchema.safeParse(form)
}
