// Validation of the event form: from the texts typed by the person to the
// timing (days or exact instants in Europe/Rome) and the repetition rule.
// Same limits as the database CHECKs (migration calendars).

import {
  parseFieldInputs,
  type FieldInputs,
  type FieldSpec,
  type FieldValues,
} from '@/lib/fields/fields.ts'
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
/** Most chosen dates of one rule (database: at most 200). */
export const MAX_CHOSEN_DATES = 200

/** What the event form holds: texts as typed, plus a few choices. */
export interface EventFormState {
  title: string
  /** '' = no calendar ("---", projects only). */
  calendarId: string
  /**
   * Waste calendar only: the type collected ('' for other events). The title
   * and color are then those of the type.
   */
  wasteTypeId: string
  /** A palette color, or '' for the color of the calendar. */
  color: string
  description: string
  allDay: boolean
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  /** 'dates': only the chosen dates (dates), no rule */
  frequency: 'none' | 'dates' | Frequency
  /** Chosen dates ('YYYY-MM-DD'), for frequency 'dates' */
  dates: string[]
  interval: string
  /** Weekly: Monday = 0 … Sunday = 6 */
  weekdays: number[]
  monthlyMode: MonthlyMode
  endKind: RepeatEnd['kind']
  until: string
  count: string
  /**
   * Custom fields, as typed, by key. Inputs of fields of another calendar
   * stay while the form is open: choosing that calendar again finds them.
   */
  fields: FieldInputs
}

export interface EventFormValues {
  /** null: a project without a calendar. */
  calendarId: string | null
  /** Waste calendar only; null for other events */
  wasteTypeId: string | null
  /** Empty for a collection: the database writes the name of the type */
  title: string
  /** null = the color of the calendar */
  color: string | null
  description: string | null
  timing: Timing
  /** null = no repetition */
  repeat: Repeat | null
  rrule: string | null
  /** Chosen dates, in order; null = none */
  rdates: string[] | null
  /** Values of the custom fields of the chosen calendar (empty ones left out). */
  customFields: FieldValues
}

type BaseValues = Omit<EventFormValues, 'customFields'>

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
      .max(EVENT_TITLE_MAX_LENGTH, {
        error: `Il titolo può avere al massimo ${EVENT_TITLE_MAX_LENGTH} caratteri`,
      }),
    calendarId: z.union([z.literal(''), z.uuid()], {
      error: 'Scegli un calendario',
    }),
    wasteTypeId: z.union([z.literal(''), z.uuid()], {
      error: 'Scegli il tipo di rifiuto',
    }),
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
    frequency: z.enum([
      'none',
      'dates',
      'daily',
      'weekly',
      'monthly',
      'yearly',
    ]),
    dates: z.array(z.string()),
    interval: z.string(),
    weekdays: z.array(z.number().int().min(0).max(6)),
    monthlyMode: z.enum(['day', 'weekday', 'last-weekday', 'last-day']),
    endKind: z.enum(['never', 'until', 'count']),
    until: z.string(),
    count: z.string(),
  })
  .transform(
    (
      form,
      ctx,
    ): Omit<BaseValues, 'calendarId'> & {
      calendarId: string
    } => {
      const fail = (path: string, message: string) => {
        ctx.addIssue({ code: 'custom', path: [path], message })
        return z.NEVER
      }

      const waste = form.wasteTypeId !== ''
      if (!waste && form.title === '')
        return fail('title', 'Inserisci il titolo')
      const common = {
        calendarId: form.calendarId,
        wasteTypeId: waste ? form.wasteTypeId : null,
        title: waste ? '' : form.title,
        // A collection takes the color of its type
        color: waste ? null : form.color,
        description: form.description,
      }

      // Chosen dates: the event is on the first one, at the times of the form
      let { startDate, endDate } = form
      let rdates: string[] | null = null
      if (form.frequency === 'dates') {
        const days = [...new Set(form.dates)].sort()
        if (days.length === 0) return fail('dates', 'Aggiungi almeno una data')
        if (!days.every(isLocalDate)) return fail('dates', 'Data non valida')
        if (days.length > MAX_CHOSEN_DATES) {
          return fail('dates', `Al massimo ${MAX_CHOSEN_DATES} date`)
        }
        startDate = endDate = days[0]!
        rdates = days
      }

      let timing: Timing
      if (form.allDay) {
        if (endDate < startDate) {
          return fail('endDate', 'La fine non può essere prima dell’inizio')
        }
        if (daysBetween(startDate, endDate) > EVENT_MAX_DAYS) {
          return fail('endDate', 'Un evento può durare al massimo un anno')
        }
        timing = { allDay: true, startDate, endDate }
      } else {
        if (!isLocalTime(form.startTime))
          return fail('startTime', 'Ora non valida')
        if (!isLocalTime(form.endTime)) return fail('endTime', 'Ora non valida')
        const start = zonedToInstant(startDate, form.startTime)
        const end = zonedToInstant(endDate, form.endTime)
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

      if (form.frequency === 'none' || form.frequency === 'dates') {
        return { ...common, timing, repeat: null, rrule: null, rdates }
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
        ...common,
        timing,
        repeat,
        rrule: buildRRule(repeat, form.startDate),
        rdates: null,
      }
    },
  )

/** Key of the error of a custom field, e.g. "field:costo". */
export function customFieldErrorKey(key: string): string {
  return `field:${key}`
}

/**
 * Checks the form, with the custom fields of the chosen calendar (none for a
 * collection); the errors come one per field (fieldErrors). `project`: the
 * calendar may be "---" (none); for any other event it is required.
 */
export function parseEventForm(
  form: EventFormState,
  fields: readonly FieldSpec[] = [],
  { project = false }: { project?: boolean } = {},
) {
  return formSchema
    .transform((values, ctx): EventFormValues => {
      if (
        values.calendarId === '' &&
        (!project || values.wasteTypeId !== null)
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['calendarId'],
          message: 'Scegli un calendario',
        })
        return z.NEVER
      }
      const custom = parseFieldInputs(
        values.wasteTypeId === null ? fields : [],
        form.fields,
      )
      if (!custom.ok) {
        for (const [key, message] of Object.entries(custom.errors)) {
          ctx.addIssue({
            code: 'custom',
            path: [customFieldErrorKey(key)],
            message,
          })
        }
        return z.NEVER
      }
      return {
        ...values,
        calendarId: values.calendarId === '' ? null : values.calendarId,
        customFields: custom.values,
      }
    })
    .safeParse(form)
}
