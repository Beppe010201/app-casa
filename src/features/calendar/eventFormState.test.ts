import { describe, expect, it } from 'vitest'
import type { Calendar, CalendarEvent } from '@/data/types.ts'
import {
  changeField,
  editEventForm,
  newEventForm,
  newWasteRuleForm,
} from './eventFormState.ts'
import { chosenDatesEvent, wasteCalendar } from './testing/fixtures.ts'

const T = '2026-12-10T10:00:00.000Z'

const calendars: Calendar[] = [
  {
    id: 'second',
    name: 'Lavoro',
    icon: '💼',
    color: '#2563eb',
    position: 1,
    visibility: 'shared',
    kind: 'standard',
    ownerId: null,
    trackDone: false,
    templateId: null,
    updatedAt: T,
  },
  {
    id: 'first',
    name: 'Casa',
    icon: '🏠',
    color: '#0d9488',
    position: 0,
    visibility: 'shared',
    kind: 'standard',
    ownerId: null,
    trackDone: false,
    templateId: null,
    updatedAt: T,
  },
]

describe('newEventForm', () => {
  it('starts on the day, 09:00-10:00, in the first calendar, no repetition', () => {
    const form = newEventForm('2027-03-15', calendars)
    expect(form).toMatchObject({
      calendarId: 'first',
      startDate: '2027-03-15',
      endDate: '2027-03-15',
      startTime: '09:00',
      endTime: '10:00',
      allDay: false,
      frequency: 'none',
      weekdays: [0],
    })
  })

  it('has no calendar when there are none', () => {
    expect(newEventForm('2027-03-15', []).calendarId).toBe('')
  })
})

describe('editEventForm', () => {
  const event: CalendarEvent = {
    id: 'ev',
    calendarId: 'first',
    title: 'Riunione',
    color: null,
    description: 'Sala 2',
    timing: {
      allDay: false,
      startAt: '2027-01-07T13:30:00.000Z',
      endAt: '2027-01-07T14:30:00.000Z',
      timezone: 'Europe/Rome',
    },
    rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=TH;COUNT=5',
    rdates: null,
    wasteTypeId: null,
    isProject: false,
    customFields: {},
    templateId: null,
    createdAt: T,
    updatedAt: T,
  }

  it('shows the occurrence opened and the repetition of the series', () => {
    const form = editEventForm(event, {
      allDay: false,
      startAt: '2027-01-21T13:30:00.000Z',
      endAt: '2027-01-21T14:30:00.000Z',
      timezone: 'Europe/Rome',
    })
    expect(form).toMatchObject({
      title: 'Riunione',
      color: '',
      description: 'Sala 2',
      startDate: '2027-01-21',
      startTime: '14:30',
      endTime: '15:30',
      frequency: 'weekly',
      interval: '2',
      weekdays: [3],
      endKind: 'count',
      count: '5',
    })
  })

  it('reads an all-day single event', () => {
    const form = editEventForm(
      { ...event, rrule: null, description: null },
      { allDay: true, startDate: '2027-01-07', endDate: '2027-01-08' },
    )
    expect(form).toMatchObject({
      allDay: true,
      description: '',
      startDate: '2027-01-07',
      endDate: '2027-01-08',
      frequency: 'none',
      weekdays: [3],
    })
  })
})

describe('changeField', () => {
  const base = newEventForm('2027-03-15', calendars)

  it('moves the end day with the start day', () => {
    const twoDays = { ...base, endDate: '2027-03-16' }
    expect(changeField(twoDays, 'startDate', '2027-03-20').endDate).toBe(
      '2027-03-21',
    )
  })

  it('keeps the weekly day following the start, unless chosen by hand', () => {
    expect(changeField(base, 'startDate', '2027-03-17').weekdays).toEqual([2])
    const chosen = { ...base, weekdays: [0, 3] }
    expect(changeField(chosen, 'startDate', '2027-03-17').weekdays).toEqual([
      0, 3,
    ])
  })

  it('goes back to "day" when the monthly choice no longer fits', () => {
    // 31 March is the last day; 15 April is not
    const last = {
      ...newEventForm('2027-03-31', calendars),
      monthlyMode: 'last-day' as const,
    }
    expect(changeField(last, 'startDate', '2027-04-15').monthlyMode).toBe('day')
  })

  it('keeps the length when the start time changes', () => {
    expect(changeField(base, 'startTime', '11:15').endTime).toBe('12:15')
    // Never past midnight
    expect(changeField(base, 'startTime', '23:30').endTime).toBe('23:59')
  })

  it('puts the end one hour later when it was not after the start', () => {
    const odd = { ...base, startTime: '10:00', endTime: '10:00' }
    expect(changeField(odd, 'startTime', '12:00').endTime).toBe('13:00')
  })

  it('leaves the end time alone over several days', () => {
    const long = { ...base, endDate: '2027-03-16', endTime: '08:00' }
    expect(changeField(long, 'startTime', '20:00').endTime).toBe('08:00')
  })
})

describe('collections', () => {
  it('a new event never goes in the waste calendar, even if it comes first', () => {
    const form = newEventForm('2027-03-15', [
      wasteCalendar({ position: -1 }),
      ...calendars,
    ])
    expect(form.calendarId).not.toBe(wasteCalendar().id)
    expect(form.wasteTypeId).toBe('')
  })

  it('a new rule: the type, all day, every week on that weekday', () => {
    const form = newWasteRuleForm('2027-03-16', 'waste-cal', 'glass')
    expect(form).toMatchObject({
      calendarId: 'waste-cal',
      wasteTypeId: 'glass',
      title: '',
      allDay: true,
      frequency: 'weekly',
      weekdays: [1],
      dates: [],
    })
  })

  it('editing chosen dates: the list, no title or color of its own', () => {
    const event = chosenDatesEvent(['2027-01-07', '2027-02-04'])
    const form = editEventForm(event, event.timing)
    expect(form).toMatchObject({
      wasteTypeId: event.wasteTypeId,
      title: '',
      color: '',
      frequency: 'dates',
      dates: ['2027-01-07', '2027-02-04'],
    })
  })

  it('switching to chosen dates starts from the day shown', () => {
    const base = newWasteRuleForm('2027-03-16', 'waste-cal', 'glass')
    expect(changeField(base, 'frequency', 'dates').dates).toEqual([
      '2027-03-16',
    ])
    const withDates = { ...base, dates: ['2027-04-01'] }
    expect(changeField(withDates, 'frequency', 'dates').dates).toEqual([
      '2027-04-01',
    ])
  })
})
