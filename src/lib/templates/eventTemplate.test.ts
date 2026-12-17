import { describe, expect, it } from 'vitest'
// The migration as text (Vite "?raw" import)
import sql from '../../../supabase/migrations/20261214211542_templates_fields_projects.sql?raw'
import sql11 from '../../../supabase/migrations/20261216140000_projects_without_calendar.sql?raw'
import {
  readCalendarTemplate,
  templateFromCalendar,
} from './calendarTemplate.ts'
import {
  readEventTemplate,
  templateCalendar,
  templateFromEvent,
  templateTimes,
} from './eventTemplate.ts'

const CASA = '11111111-1111-4111-8111-111111111111'

const timed = {
  allDay: false as const,
  startAt: '2027-03-01T08:30:00.000Z', // 09:30 in Rome
  endAt: '2027-03-01T10:00:00.000Z',
  timezone: 'Europe/Rome',
}

const event = (over: Record<string, unknown> = {}) => ({
  title: 'Cambio filtro',
  description: null,
  color: null,
  calendarId: CASA,
  timing: timed,
  rrule: 'FREQ=MONTHLY;INTERVAL=6;UNTIL=20281231',
  isProject: false,
  customFields: { costo: 40, vecchio: 'x' },
  ...over,
})

const COSTO = {
  key: 'costo',
  label: 'Costo',
  type: 'number' as const,
  options: {},
  required: false,
}

describe('templateFromEvent', () => {
  it('keeps time and length, the rule without its end, the matching values', () => {
    const payload = templateFromEvent(event(), 'Casa', [COSTO], [])
    expect(payload.event).toMatchObject({
      title: 'Cambio filtro',
      calendarId: CASA,
      calendarName: 'Casa',
      allDay: false,
      startTime: '09:30',
      minutes: 90,
      days: null,
      rrule: 'FREQ=MONTHLY;INTERVAL=6',
      isProject: false,
    })
    expect(payload.customFields).toEqual({ costo: 40 })
    expect(readEventTemplate(1, JSON.parse(JSON.stringify(payload)))).toEqual({
      ok: true,
      payload,
    })
  })

  it('keeps the sections of a project, which never repeats', () => {
    const sections = [
      {
        title: 'Da fare',
        type: 'checklist' as const,
        body: null,
        items: [{ text: 'Scatoloni', quantity: null, unit: null }],
      },
    ]
    const payload = templateFromEvent(
      event({
        isProject: true,
        rrule: null,
        timing: {
          allDay: true,
          startDate: '2027-05-01',
          endDate: '2027-05-03',
        },
      }),
      'Casa',
      [],
      sections,
    )
    expect(payload.event).toMatchObject({ allDay: true, days: 3, rrule: null })
    expect(payload.sections).toEqual(sections)
  })

  it('refuses sections on an event that is not a project, and a repeating project', () => {
    const base = templateFromEvent(event(), 'Casa', [], [])
    expect(
      readEventTemplate(1, {
        ...base,
        sections: [{ title: 'X', type: 'text', body: null, items: [] }],
      }).ok,
    ).toBe(false)
    expect(
      readEventTemplate(1, {
        ...base,
        event: { ...base.event, isProject: true },
      }).ok,
    ).toBe(false)
    expect(readEventTemplate(2, base)).toEqual({
      ok: false,
      error: 'unsupported_version',
    })
  })
})

describe('projects without a calendar', () => {
  const project = event({
    calendarId: null,
    isProject: true,
    rrule: null,
    timing: { allDay: true, startDate: '2027-05-01', endDate: '2027-05-01' },
  })

  it('a project without a calendar gives a template without one', () => {
    const payload = templateFromEvent(project, 'Casa', [], [])
    expect(payload.event).toMatchObject({
      calendarId: null,
      calendarName: null,
      noCalendar: true,
    })
    expect(readEventTemplate(1, JSON.parse(JSON.stringify(payload))).ok).toBe(
      true,
    )
  })

  it('older contents, without noCalendar, read as with a calendar', () => {
    const payload = templateFromEvent(event(), 'Casa', [], [])
    const { noCalendar: _dropped, ...older } = payload.event
    const read = readEventTemplate(1, { ...payload, event: older })
    expect(read.ok && read.payload.event.noCalendar).toBe(false)
  })

  it('only a project can be without a calendar', () => {
    const payload = templateFromEvent(event(), 'Casa', [], [])
    expect(
      readEventTemplate(1, {
        ...payload,
        event: { ...payload.event, noCalendar: true },
      }).ok,
    ).toBe(false)
  })
})

describe('using an event template', () => {
  it('places it on the chosen day, also across midnight', () => {
    const payload = templateFromEvent(
      event({
        timing: {
          ...timed,
          startAt: '2027-03-01T21:00:00.000Z', // 22:00
          endAt: '2027-03-02T00:30:00.000Z', // 01:30 next day
        },
      }),
      'Casa',
      [],
      [],
    )
    expect(templateTimes(payload.event, '2027-07-10')).toEqual({
      allDay: false,
      startDate: '2027-07-10',
      endDate: '2027-07-11',
      startTime: '22:00',
      endTime: '01:30',
    })
  })

  it('finds the calendar by id, else by name, else none', () => {
    const part = { calendarId: CASA, calendarName: 'Casa' }
    expect(templateCalendar(part, [{ id: CASA, name: 'Casa' }])).toBe(CASA)
    const other = '22222222-2222-4222-8222-222222222222'
    expect(templateCalendar(part, [{ id: other, name: 'CASA' }])).toBe(other)
    expect(templateCalendar(part, [{ id: other, name: 'Lavoro' }])).toBeNull()
  })
})

describe('calendar templates', () => {
  it('round-trips emoji, color, "eventi da spuntare" and fields', () => {
    const payload = templateFromCalendar(
      { icon: '🔧', color: '#57534e', trackDone: true },
      [COSTO],
    )
    expect(
      readCalendarTemplate(1, JSON.parse(JSON.stringify(payload))),
    ).toEqual({ ok: true, payload })
    expect(
      readCalendarTemplate(1, { ...payload, fields: [COSTO, COSTO] }).ok,
    ).toBe(false)
  })
})

describe('starting templates of the migration', () => {
  // The JSON between $json$ … $json$ in the migration must be readable by the
  // app: a mistake there would show "Modello non leggibile" in production.
  const rows = [
    ...sql.matchAll(
      /\('(event|calendar)', '([^']+)', '(?:[^']|'')*', \$json\$([\s\S]*?)\$json\$\)/g,
    ),
  ]

  it('has the four templates', () => {
    expect(rows.map((row) => row[2])).toEqual([
      'Trasloco',
      'Vacanza',
      'Manutenzioni',
      'Compleanni',
    ])
  })

  it.each(rows.map((row) => [row[2], row[1], row[3]] as const))(
    '%s is readable',
    (_name, kind, json) => {
      const payload: unknown = JSON.parse(json)
      const read =
        kind === 'event'
          ? readEventTemplate(1, payload)
          : readCalendarTemplate(1, payload)
      expect(read.ok).toBe(true)
    },
  )
})

describe('starting templates of migration 11', () => {
  const rows = [
    ...sql11.matchAll(
      /\('(event|calendar)', '([^']+)', '(?:[^']|'')*', \$json\$([\s\S]*?)\$json\$\)/g,
    ),
  ]

  it('has the same four templates', () => {
    expect(rows.map((row) => row[2])).toEqual([
      'Trasloco',
      'Vacanza',
      'Manutenzioni',
      'Compleanni',
    ])
  })

  it('Trasloco and Vacanza are readable and without a calendar', () => {
    for (const row of rows.filter((r) => r[1] === 'event')) {
      const read = readEventTemplate(1, JSON.parse(row[3]!))
      expect(read.ok && read.payload.event.noCalendar).toBe(true)
    }
  })
})
