// Content of a calendar template (templates.payload, target_type 'calendar'),
// version 1: emoji, color, "eventi da spuntare" and the custom fields of the
// events. The events of the calendar are not part of it. Name and visibility
// are chosen when the calendar is made.

import { isSingleEmoji } from '../emoji/emoji.ts'
import {
  fieldSpecSchema,
  MAX_FIELDS,
  type FieldSpec,
} from '../fields/fields.ts'
import { isHexColor } from '../palette.ts'
import { z } from '../zod.ts'
import { uniqueFieldKeys, type TemplateReadResult } from './common.ts'

export const CALENDAR_TEMPLATE_SCHEMA_VERSION = 1

export const calendarTemplatePayloadSchema = z.object({
  calendar: z.object({
    icon: z.string().refine(isSingleEmoji),
    color: z.string().refine(isHexColor),
    trackDone: z.boolean(),
  }),
  fields: z.array(fieldSpecSchema).max(MAX_FIELDS).refine(uniqueFieldKeys),
})

export type CalendarTemplatePayload = z.infer<
  typeof calendarTemplatePayloadSchema
>

export function readCalendarTemplate(
  schemaVersion: number,
  payload: unknown,
): TemplateReadResult<CalendarTemplatePayload> {
  if (schemaVersion !== CALENDAR_TEMPLATE_SCHEMA_VERSION) {
    return { ok: false, error: 'unsupported_version' }
  }
  const parsed = calendarTemplatePayloadSchema.safeParse(payload)
  return parsed.success
    ? { ok: true, payload: parsed.data }
    : { ok: false, error: 'invalid_content' }
}

interface SourceCalendar {
  icon: string
  color: string
  trackDone: boolean
}

/** "Salva come modello" from the calendar editor. */
export function templateFromCalendar(
  calendar: SourceCalendar,
  fields: readonly FieldSpec[],
): CalendarTemplatePayload {
  return calendarTemplatePayloadSchema.parse({
    calendar: {
      icon: calendar.icon,
      color: calendar.color,
      trackDone: calendar.trackDone,
    },
    fields: fields.slice(0, MAX_FIELDS),
  })
}
