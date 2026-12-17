// Making events and calendars from templates, and the content of a template
// from an event. Several saves in a row: if one fails, what was just made is
// deleted, as for "Nuova lista da modello".

import type { CalendarChange } from '@/data/calendarRealtime.ts'
import { calendarsRepo } from '@/data/calendarsRepo.ts'
import { eventsRepo } from '@/data/eventsRepo.ts'
import { fieldDefinitionsRepo } from '@/data/fieldDefinitionsRepo.ts'
import { projectSectionsRepo } from '@/data/projectSectionsRepo.ts'
import type {
  Calendar,
  CalendarEvent,
  CalendarVisibility,
  FieldDefinition,
  ProjectSection,
  SectionItem,
} from '@/data/types.ts'
import {
  editEventForm,
  newEventForm,
} from '@/features/calendar/eventFormState.ts'
import { calendarFields } from '@/features/fields/fieldsOf.ts'
import { newId } from '@/lib/ids.ts'
import { PALETTE } from '@/lib/palette.ts'
import type { SectionDraft } from '@/lib/projects/sections.ts'
import type { Timing } from '@/lib/recurrence/expand.ts'
import type { LocalDate } from '@/lib/recurrence/localDate.ts'
import { zonedToInstant } from '@/lib/recurrence/zoned.ts'
import type { CalendarTemplatePayload } from '@/lib/templates/calendarTemplate.ts'
import {
  templateCalendar,
  templateTimes,
  type EventTemplatePayload,
} from '@/lib/templates/eventTemplate.ts'
import type {
  EventFormState,
  EventFormValues,
} from '@/lib/validation/eventForms.ts'

/** The sections of a project with their items, as a template keeps them. */
export function sectionDrafts(
  eventId: string,
  sections: readonly ProjectSection[],
  items: readonly SectionItem[],
): SectionDraft[] {
  return sections
    .filter((section) => section.eventId === eventId)
    .sort((a, b) => a.position - b.position)
    .map((section) => ({
      title: section.title,
      type: section.type,
      body: section.type === 'text' ? section.body : null,
      items:
        section.type === 'text'
          ? []
          : items
              .filter((item) => item.sectionId === section.id)
              .sort((a, b) => a.position - b.position)
              .map((item) => ({
                text: item.text,
                quantity: item.quantity,
                unit: item.unit,
              })),
    }))
}

/**
 * The event form filled from a template, on `day`. The calendar is the one
 * of the template if still there (or one with its name), else the first one;
 * a project template "without a calendar" gives "---".
 */
export function formFromEventTemplate(
  payload: EventTemplatePayload,
  day: LocalDate,
  calendars: readonly Calendar[],
  fields: readonly FieldDefinition[],
): EventFormState {
  const base = newEventForm(day, calendars)
  const part = payload.event
  const calendarId = part.noCalendar
    ? null
    : (templateCalendar(
        part,
        calendars.filter((calendar) => calendar.kind === 'standard'),
      ) ?? base.calendarId)
  const times = templateTimes(part, day)
  const timing: Timing = times.allDay
    ? { allDay: true, startDate: times.startDate, endDate: times.endDate }
    : {
        allDay: false,
        startAt: zonedToInstant(
          times.startDate,
          times.startTime!,
        ).toISOString(),
        endAt: zonedToInstant(times.endDate, times.endTime!).toISOString(),
        timezone: 'Europe/Rome',
      }
  // The same steps as opening an event with these values
  const asEvent: CalendarEvent = {
    id: '',
    calendarId,
    title: part.title,
    color: PALETTE.some((color) => color.value === part.color)
      ? part.color
      : null,
    description: part.description,
    timing,
    rrule: part.isProject ? null : part.rrule,
    rdates: null,
    wasteTypeId: null,
    isProject: part.isProject,
    customFields: payload.customFields,
    templateId: null,
    createdAt: '',
    updatedAt: '',
  }
  return editEventForm(asEvent, timing, calendarFields(fields, calendarId))
}

interface EventFromTemplateInput {
  householdId: string
  templateId: string
  values: EventFormValues
  isProject: boolean
  sections: readonly SectionDraft[]
}

/** The event (linked to the template), then its sections and their items. */
export async function createEventFromTemplate({
  householdId,
  templateId,
  values,
  isProject,
  sections,
}: EventFromTemplateInput): Promise<CalendarChange[]> {
  const event = await eventsRepo.create({
    householdId,
    calendarId: values.calendarId,
    wasteTypeId: null,
    title: values.title,
    color: values.color,
    description: values.description,
    timing: values.timing,
    rrule: isProject ? null : values.rrule,
    rdates: null,
    customFields: values.customFields,
    isProject,
    templateId,
  })
  const changes: CalendarChange[] = [
    { table: 'events', kind: 'upsert', row: event },
  ]
  if (!isProject || sections.length === 0) return changes
  try {
    const withIds = sections.map((section) => ({ id: newId(), section }))
    const savedSections = await projectSectionsRepo.createSections(
      withIds.map(({ id, section }, position) => ({
        id,
        householdId,
        eventId: event.id,
        title: section.title,
        type: section.type,
        body: section.body,
        position,
      })),
    )
    const savedItems = await projectSectionsRepo.createItems(
      withIds.flatMap(({ id, section }) =>
        section.items.map((item, position) => ({
          householdId,
          sectionId: id,
          text: item.text,
          quantity: item.quantity,
          unit: item.unit,
          position,
        })),
      ),
    )
    for (const row of savedSections) {
      changes.push({ table: 'sections', kind: 'upsert', row })
    }
    for (const row of savedItems) {
      changes.push({ table: 'sectionItems', kind: 'upsert', row })
    }
    return changes
  } catch (error) {
    // Not half a project: sections and items go with it
    await eventsRepo.remove(event.id).catch(() => undefined)
    throw error
  }
}

interface CalendarFromTemplateInput {
  householdId: string
  templateId: string
  content: CalendarTemplatePayload
  name: string
  visibility: CalendarVisibility
  position: number
}

/** The calendar (linked to the template), then the fields of its events. */
export async function createCalendarFromTemplate({
  householdId,
  templateId,
  content,
  name,
  visibility,
  position,
}: CalendarFromTemplateInput): Promise<CalendarChange[]> {
  const calendar = await calendarsRepo.create({
    householdId,
    name,
    icon: content.calendar.icon,
    color: content.calendar.color,
    trackDone: content.calendar.trackDone,
    visibility,
    position,
    templateId,
  })
  try {
    const fields = await fieldDefinitionsRepo.createMany(
      content.fields.map((spec, index) => ({
        householdId,
        owner: { calendarId: calendar.id },
        spec,
        position: index,
      })),
    )
    return [
      { table: 'calendars', kind: 'upsert', row: calendar },
      ...fields.map((row): CalendarChange => ({
        table: 'fields',
        kind: 'upsert',
        row,
      })),
    ]
  } catch (error) {
    await calendarsRepo.remove(calendar.id).catch(() => undefined)
    throw error
  }
}

/** Links an event to the template saved from it ("Aggiorna il modello"). */
export async function linkEventTemplate(
  eventId: string,
  templateId: string,
): Promise<CalendarChange> {
  const row = await eventsRepo.update(eventId, { templateId })
  return { table: 'events', kind: 'upsert', row }
}

/** Links a calendar to the template saved from it ("Aggiorna il modello"). */
export async function linkCalendarTemplate(
  calendarId: string,
  templateId: string,
): Promise<CalendarChange> {
  const row = await calendarsRepo.update(calendarId, { templateId })
  return { table: 'calendars', kind: 'upsert', row }
}
