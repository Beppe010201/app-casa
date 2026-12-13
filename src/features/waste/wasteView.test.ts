import { describe, expect, it } from 'vitest'
import {
  calendar,
  chosenDatesEvent,
  GLASS_ID,
  PAPER_ID,
  T,
  wasteCalendar,
  weeklyEvent,
} from '@/features/calendar/testing/fixtures.ts'
import { describeRule, wasteOccurrences } from './wasteView.ts'

const paper = weeklyEvent({
  id: '79797979-7979-4979-8979-797979797979',
  calendarId: wasteCalendar().id,
  wasteTypeId: PAPER_ID,
  title: 'Carta',
  timing: { allDay: true, startDate: '2027-01-05', endDate: '2027-01-05' },
  rrule: 'FREQ=WEEKLY;BYDAY=TU',
})
const glass = chosenDatesEvent(['2027-01-07', '2027-02-04'])
const rows = {
  calendars: [calendar(), wasteCalendar()],
  events: [weeklyEvent(), paper, glass],
  exceptions: [],
  statuses: [],
}

describe('wasteOccurrences', () => {
  it('only the collections, in order, even with the waste calendar hidden elsewhere', () => {
    const shown = wasteOccurrences(
      rows,
      wasteCalendar(),
      '2027-01-04',
      '2027-01-13',
    )
    expect(shown.map((o) => [o.key, o.event.wasteTypeId])).toEqual([
      ['2027-01-05', PAPER_ID],
      ['2027-01-07', GLASS_ID],
      ['2027-01-12', PAPER_ID],
    ])
  })

  it('a cancelled collection is not shown', () => {
    const shown = wasteOccurrences(
      {
        ...rows,
        exceptions: [
          {
            id: 'exc',
            eventId: paper.id,
            occurrenceKey: '2027-01-12',
            action: 'cancelled',
            updatedAt: T,
          },
        ],
      },
      wasteCalendar(),
      '2027-01-12',
      '2027-01-12',
    )
    expect(shown).toEqual([])
  })
})

describe('describeRule', () => {
  it('a repetition, chosen dates from today on, a single day', () => {
    expect(describeRule(paper, '2027-01-01')).toBe('Ogni settimana, mar')
    expect(describeRule(glass, '2027-01-10')).toBe('Date scelte: gio 4 feb')
    expect(describeRule(glass, '2027-03-01')).toBe(
      'Date scelte: Nessuna data nei prossimi giorni',
    )
    expect(describeRule({ ...paper, rrule: null }, '2027-01-01')).toBe(
      'Solo mar 5 gen',
    )
  })
})
