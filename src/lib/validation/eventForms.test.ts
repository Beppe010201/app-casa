import { describe, expect, it } from 'vitest'
import { fieldErrors } from './fieldErrors.ts'
import { parseEventForm, type EventFormState } from './eventForms.ts'

const CAL = '44444444-4444-4444-8444-444444444444'

const base: EventFormState = {
  title: '  Idraulico  ',
  calendarId: CAL,
  wasteTypeId: '',
  color: '',
  description: '',
  allDay: false,
  startDate: '2027-03-28',
  startTime: '09:00',
  endDate: '2027-03-28',
  endTime: '10:30',
  frequency: 'none',
  dates: [],
  interval: '1',
  weekdays: [],
  monthlyMode: 'day',
  endKind: 'never',
  until: '',
  count: '10',
  fields: {},
}

function errorsOf(form: EventFormState) {
  const result = parseEventForm(form)
  if (result.success) throw new Error('expected errors')
  return fieldErrors(result.error)
}

describe('parseEventForm', () => {
  it('a timed event: exact instants in Europe/Rome (summer time from that night)', () => {
    const result = parseEventForm(base)
    expect(result.success && result.data).toEqual({
      calendarId: CAL,
      title: 'Idraulico',
      color: null,
      description: null,
      timing: {
        allDay: false,
        startAt: '2027-03-28T07:00:00.000Z',
        endAt: '2027-03-28T08:30:00.000Z',
        timezone: 'Europe/Rome',
      },
      repeat: null,
      rrule: null,
      rdates: null,
      wasteTypeId: null,
      customFields: {},
    })
  })

  it('an all-day event over several days', () => {
    const result = parseEventForm({
      ...base,
      allDay: true,
      startTime: '',
      endTime: '',
      endDate: '2027-03-30',
    })
    expect(result.success && result.data.timing).toEqual({
      allDay: true,
      startDate: '2027-03-28',
      endDate: '2027-03-30',
    })
  })

  it('every 2 weeks on Monday and Thursday until a day', () => {
    const result = parseEventForm({
      ...base,
      startDate: '2027-01-04',
      endDate: '2027-01-04',
      frequency: 'weekly',
      interval: '2',
      weekdays: [3, 0],
      endKind: 'until',
      until: '2027-03-31',
    })
    expect(result.success && result.data.rrule).toBe(
      'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH;UNTIL=20270331',
    )
  })

  it('monthly on the last Friday, 6 times', () => {
    const result = parseEventForm({
      ...base,
      startDate: '2027-01-29',
      endDate: '2027-01-29',
      frequency: 'monthly',
      monthlyMode: 'last-weekday',
      endKind: 'count',
      count: '6',
    })
    expect(result.success && result.data.rrule).toBe(
      'FREQ=MONTHLY;BYDAY=-1FR;COUNT=6',
    )
  })

  it('missing title, end before start', () => {
    expect(errorsOf({ ...base, title: '  ' })).toHaveProperty('title')
    expect(errorsOf({ ...base, endTime: '08:00' })).toEqual({
      endTime: 'La fine non può essere prima dell’inizio',
    })
    expect(
      errorsOf({ ...base, allDay: true, endDate: '2027-03-27' }),
    ).toHaveProperty('endDate')
  })

  it('times and dates that do not exist', () => {
    expect(errorsOf({ ...base, startTime: '25:00' })).toHaveProperty(
      'startTime',
    )
    expect(errorsOf({ ...base, startDate: '2027-02-30' })).toHaveProperty(
      'startDate',
    )
  })

  it('longer than a year', () => {
    expect(
      errorsOf({ ...base, allDay: true, endDate: '2028-03-29' }),
    ).toHaveProperty('endDate')
  })

  it('repetition: interval, weekdays, end', () => {
    const weekly = { ...base, frequency: 'weekly' as const }
    expect(
      errorsOf({ ...weekly, weekdays: [6], interval: '0' }),
    ).toHaveProperty('interval')
    expect(errorsOf({ ...weekly, interval: '1' })).toEqual({
      weekdays: 'Scegli almeno un giorno',
    })
    expect(
      errorsOf({
        ...base,
        frequency: 'daily',
        endKind: 'until',
        until: '2027-03-01',
      }),
    ).toHaveProperty('until')
    expect(
      errorsOf({ ...base, frequency: 'daily', endKind: 'count', count: 'x' }),
    ).toHaveProperty('count')
  })

  it('no calendar chosen', () => {
    expect(errorsOf({ ...base, calendarId: '' })).toHaveProperty('calendarId')
  })

  it('a project may have no calendar ("---"); an ordinary event may not', () => {
    const project = parseEventForm({ ...base, calendarId: '' }, [], {
      project: true,
    })
    expect(project.success && project.data.calendarId).toBeNull()
    const inCalendar = parseEventForm(base, [], { project: true })
    expect(inCalendar.success && inCalendar.data.calendarId).toBe(CAL)
    const ordinary = parseEventForm({ ...base, calendarId: '' })
    expect(ordinary.success).toBe(false)
  })

  it('color: none (the calendar one) or a palette color', () => {
    const colorOf = (color: string) => {
      const result = parseEventForm({ ...base, color })
      return result.success ? result.data.color : 'error'
    }
    expect(colorOf('')).toBeNull()
    expect(colorOf('#dc2626')).toBe('#dc2626')
    expect(errorsOf({ ...base, color: 'blue' })).toHaveProperty('color')
    // Same rule as the database: lowercase, from the palette only
    expect(errorsOf({ ...base, color: '#DC2626' })).toHaveProperty('color')
    expect(errorsOf({ ...base, color: '#123456' })).toHaveProperty('color')
  })
})

describe('parseEventForm: collections', () => {
  const TYPE = '46464646-4646-4646-8646-464646464646'
  const waste: EventFormState = {
    ...base,
    title: '',
    wasteTypeId: TYPE,
    color: '#2563eb',
    allDay: true,
  }

  it('no title needed: the type gives it; no color of its own', () => {
    const result = parseEventForm(waste)
    expect(result.success && result.data).toMatchObject({
      wasteTypeId: TYPE,
      title: '',
      color: null,
      rdates: null,
    })
  })

  it('an ordinary event still needs its title', () => {
    expect(errorsOf({ ...base, title: '   ' })).toEqual({
      title: 'Inserisci il titolo',
    })
  })

  it('chosen dates: in order, without repeats, the event on the first one', () => {
    const result = parseEventForm({
      ...waste,
      frequency: 'dates',
      dates: ['2027-02-04', '2027-01-07', '2027-02-04'],
      startDate: '2026-12-01',
      endDate: '2026-12-01',
    })
    expect(result.success && result.data).toMatchObject({
      timing: { allDay: true, startDate: '2027-01-07', endDate: '2027-01-07' },
      repeat: null,
      rrule: null,
      rdates: ['2027-01-07', '2027-02-04'],
    })
  })

  it('chosen dates: at least one, valid, at most 200', () => {
    expect(errorsOf({ ...waste, frequency: 'dates', dates: [] })).toEqual({
      dates: 'Aggiungi almeno una data',
    })
    expect(
      errorsOf({ ...waste, frequency: 'dates', dates: ['2027-02-30'] }),
    ).toEqual({ dates: 'Data non valida' })
    const many = Array.from({ length: 201 }, (_, i) => {
      const day = new Date(Date.UTC(2027, 0, 1 + i))
      return day.toISOString().slice(0, 10)
    })
    expect(errorsOf({ ...waste, frequency: 'dates', dates: many })).toEqual({
      dates: 'Al massimo 200 date',
    })
  })

  it('chosen dates at a time: the times of the form on each date', () => {
    const result = parseEventForm({
      ...waste,
      allDay: false,
      startTime: '20:00',
      endTime: '21:00',
      frequency: 'dates',
      dates: ['2027-01-07'],
    })
    expect(result.success && result.data.timing).toEqual({
      allDay: false,
      startAt: '2027-01-07T19:00:00.000Z',
      endAt: '2027-01-07T20:00:00.000Z',
      timezone: 'Europe/Rome',
    })
  })
})
