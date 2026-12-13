import { describe, expect, it } from 'vitest'
import { fieldErrors } from './fieldErrors.ts'
import { parseEventForm, type EventFormState } from './eventForms.ts'

const CAL = '44444444-4444-4444-8444-444444444444'

const base: EventFormState = {
  title: '  Idraulico  ',
  calendarId: CAL,
  color: '',
  description: '',
  allDay: false,
  startDate: '2027-03-28',
  startTime: '09:00',
  endDate: '2027-03-28',
  endTime: '10:30',
  frequency: 'none',
  interval: '1',
  weekdays: [],
  monthlyMode: 'day',
  endKind: 'never',
  until: '',
  count: '10',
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
