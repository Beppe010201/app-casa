import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CAL_ID,
  calendar,
  field,
  project,
  section,
  sectionItem,
} from '@/features/calendar/testing/fixtures.ts'
import type { EventFormValues } from '@/lib/validation/eventForms.ts'
import {
  createCalendarFromTemplate,
  createEventFromTemplate,
  formFromEventTemplate,
  sectionDrafts,
} from './fromTemplate.ts'

const events = vi.hoisted(() => ({
  create: vi.fn(),
  remove: vi.fn(),
  update: vi.fn(),
}))
vi.mock('@/data/eventsRepo.ts', () => ({ eventsRepo: events }))
const calendars = vi.hoisted(() => ({
  create: vi.fn(),
  remove: vi.fn(),
  update: vi.fn(),
}))
vi.mock('@/data/calendarsRepo.ts', () => ({ calendarsRepo: calendars }))
const sections = vi.hoisted(() => ({
  createSections: vi.fn(),
  createItems: vi.fn(),
}))
vi.mock('@/data/projectSectionsRepo.ts', () => ({
  projectSectionsRepo: sections,
}))
const fields = vi.hoisted(() => ({ createMany: vi.fn() }))
vi.mock('@/data/fieldDefinitionsRepo.ts', () => ({
  fieldDefinitionsRepo: fields,
}))

const HOUSE = '33333333-3333-4333-8333-333333333333'

const values: EventFormValues = {
  calendarId: CAL_ID,
  wasteTypeId: null,
  title: 'Trasloco',
  color: null,
  description: null,
  timing: { allDay: true, startDate: '2027-05-10', endDate: '2027-05-11' },
  repeat: null,
  rrule: null,
  rdates: null,
  customFields: {},
}

const drafts = [
  {
    title: 'Da fare',
    type: 'checklist' as const,
    body: null,
    items: [
      { text: 'Disdire le utenze', quantity: null, unit: null },
      { text: 'Cambio di residenza', quantity: null, unit: null },
    ],
  },
  { title: 'Indirizzi', type: 'text' as const, body: 'Via…', items: [] },
]

beforeEach(() => {
  vi.resetAllMocks()
  events.create.mockResolvedValue(project())
  events.remove.mockResolvedValue(undefined)
  calendars.remove.mockResolvedValue(undefined)
  sections.createSections.mockImplementation((rows: unknown[]) =>
    Promise.resolve(rows.map(() => section())),
  )
  sections.createItems.mockImplementation((rows: unknown[]) =>
    Promise.resolve(rows.map((_, i) => sectionItem(`item-${i}`, 'x'))),
  )
})

describe('createEventFromTemplate', () => {
  it('makes the project linked to the template, then sections and items', async () => {
    const changes = await createEventFromTemplate({
      householdId: HOUSE,
      templateId: 't-move',
      values,
      isProject: true,
      sections: drafts,
    })
    expect(events.create).toHaveBeenCalledWith(
      expect.objectContaining({ isProject: true, templateId: 't-move' }),
    )
    const sent = sections.createSections.mock.calls[0]![0] as {
      id: string
      position: number
      title: string
    }[]
    expect(sent.map((s) => [s.title, s.position])).toEqual([
      ['Da fare', 0],
      ['Indirizzi', 1],
    ])
    // The items point to the ids chosen for their section
    expect(sections.createItems).toHaveBeenCalledWith([
      expect.objectContaining({
        sectionId: sent[0]!.id,
        text: 'Disdire le utenze',
        position: 0,
      }),
      expect.objectContaining({
        sectionId: sent[0]!.id,
        text: 'Cambio di residenza',
        position: 1,
      }),
    ])
    expect(changes.map((c) => c.table)).toEqual([
      'events',
      'sections',
      'sections',
      'sectionItems',
      'sectionItems',
    ])
  })

  it('if the sections fail, the project just made is deleted', async () => {
    sections.createItems.mockRejectedValue(new Error('boom'))
    await expect(
      createEventFromTemplate({
        householdId: HOUSE,
        templateId: 't-move',
        values,
        isProject: true,
        sections: drafts,
      }),
    ).rejects.toThrow('boom')
    expect(events.remove).toHaveBeenCalledWith(project().id)
  })

  it('an ordinary event: no sections', async () => {
    await createEventFromTemplate({
      householdId: HOUSE,
      templateId: 't-gym',
      values: { ...values, rrule: 'FREQ=WEEKLY' },
      isProject: false,
      sections: [],
    })
    expect(events.create).toHaveBeenCalledWith(
      expect.objectContaining({ isProject: false, rrule: 'FREQ=WEEKLY' }),
    )
    expect(sections.createSections).not.toHaveBeenCalled()
  })
})

describe('createCalendarFromTemplate', () => {
  const content = {
    calendar: { icon: '🔧', color: '#2563eb', trackDone: true },
    fields: [
      {
        key: 'costo',
        label: 'Costo',
        type: 'number' as const,
        required: false,
        options: { unit: '€' },
      },
    ],
  }

  it('makes the calendar, then the fields with the same keys', async () => {
    calendars.create.mockResolvedValue(calendar())
    fields.createMany.mockResolvedValue([field()])
    const changes = await createCalendarFromTemplate({
      householdId: HOUSE,
      templateId: 't-fix',
      content,
      name: 'Manutenzioni',
      visibility: 'shared',
      position: 3,
    })
    expect(calendars.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Manutenzioni',
        icon: '🔧',
        trackDone: true,
        templateId: 't-fix',
        position: 3,
      }),
    )
    expect(fields.createMany).toHaveBeenCalledWith([
      {
        householdId: HOUSE,
        owner: { calendarId: calendar().id },
        spec: content.fields[0],
        position: 0,
      },
    ])
    expect(changes.map((c) => c.table)).toEqual(['calendars', 'fields'])
  })

  it('if the fields fail, the calendar just made is deleted', async () => {
    calendars.create.mockResolvedValue(calendar())
    fields.createMany.mockRejectedValue(new Error('boom'))
    await expect(
      createCalendarFromTemplate({
        householdId: HOUSE,
        templateId: 't-fix',
        content,
        name: 'Manutenzioni',
        visibility: 'private',
        position: 0,
      }),
    ).rejects.toThrow('boom')
    expect(calendars.remove).toHaveBeenCalledWith(calendar().id)
  })
})

describe('sectionDrafts and formFromEventTemplate', () => {
  it('keeps the sections of the project in order, without the checks', () => {
    const rows = [
      section({ id: 's2', title: 'Secondo', position: 1 }),
      section({ id: 's1', title: 'Primo', position: 0 }),
    ]
    const items = [
      sectionItem('i2', 'B', { sectionId: 's1', position: 1, checked: true }),
      sectionItem('i1', 'A', { sectionId: 's1', position: 0 }),
    ]
    const result = sectionDrafts(project().id, rows, items)
    expect(result.map((s) => s.title)).toEqual(['Primo', 'Secondo'])
    expect(result[0]!.items.map((i) => i.text)).toEqual(['A', 'B'])
    expect(result[0]!.items[0]).toEqual({
      text: 'A',
      quantity: null,
      unit: null,
    })
  })

  it('a timed template on the chosen day, in Europe/Rome', () => {
    const form = formFromEventTemplate(
      {
        event: {
          title: 'Caldaia',
          description: null,
          color: null,
          calendarId: CAL_ID,
          calendarName: null,
          noCalendar: false,
          allDay: false,
          days: null,
          startTime: '09:30',
          minutes: 120,
          rrule: null,
          isProject: false,
        },
        customFields: { costo: 80 },
        sections: [],
      },
      // The day the clocks go forward
      '2027-03-28',
      [calendar()],
      [field()],
    )
    expect(form).toMatchObject({
      title: 'Caldaia',
      calendarId: CAL_ID,
      allDay: false,
      startDate: '2027-03-28',
      startTime: '09:30',
      endDate: '2027-03-28',
      endTime: '11:30',
    })
    expect(form.fields).toMatchObject({ costo: '80' })
  })

  it('a project template without a calendar: "---", and no fields', () => {
    const form = formFromEventTemplate(
      {
        event: {
          title: 'Trasloco',
          description: null,
          color: null,
          calendarId: null,
          calendarName: null,
          noCalendar: true,
          allDay: true,
          days: 2,
          startTime: null,
          minutes: null,
          rrule: null,
          isProject: true,
        },
        customFields: { costo: 80 },
        sections: [],
      },
      '2027-05-10',
      [calendar()],
      // A field of a list has no calendar either: it must not show up
      [
        field(),
        { ...field(), id: 'list-field', calendarId: null, listId: 'l1' },
      ],
    )
    expect(form).toMatchObject({
      calendarId: '',
      startDate: '2027-05-10',
      endDate: '2027-05-11',
    })
    expect(form.fields).toEqual({})
  })

  it('a project without a calendar is made without one', async () => {
    await createEventFromTemplate({
      householdId: HOUSE,
      templateId: 'tpl-1',
      values: { ...values, calendarId: null },
      isProject: true,
      sections: [],
    })
    expect(events.create).toHaveBeenCalledWith(
      expect.objectContaining({ calendarId: null, isProject: true }),
    )
  })
})
