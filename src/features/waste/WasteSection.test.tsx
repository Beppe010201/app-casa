// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CalendarState } from '@/features/calendar/calendarState.ts'
import {
  calendar,
  chosenDatesEvent,
  GLASS_ID,
  PAPER_ID,
  wasteCalendar,
  wasteType,
  weeklyEvent,
} from '@/features/calendar/testing/fixtures.ts'
import { WasteSection } from './WasteSection.tsx'

const hook = vi.hoisted(() => ({ state: null as unknown }))
vi.mock('@/features/calendar/useCalendars.ts', () => ({
  useCalendars: () => ({
    state: hook.state,
    apply: vi.fn(),
    setDone: vi.fn(),
    setHidden: vi.fn(),
    reload: vi.fn(),
    sync: { pending: 0, sending: false, lastError: null },
    discarded: [],
    dismissDiscarded: vi.fn(),
  }),
}))
vi.mock('@/features/calendar/CalendarStatus.tsx', () => ({
  CalendarStatus: () => null,
  CalendarLoading: () => <p>Caricamento…</p>,
}))

const HOUSE = '33333333-3333-4333-8333-333333333333'
const paper = weeklyEvent({
  id: '79797979-7979-4979-8979-797979797979',
  calendarId: wasteCalendar().id,
  wasteTypeId: PAPER_ID,
  title: 'Carta',
  timing: { allDay: true, startDate: '2027-01-05', endDate: '2027-01-05' },
  rrule: 'FREQ=WEEKLY;BYDAY=TU',
})
const glass = chosenDatesEvent(['2027-01-07'])

function state(changes: Partial<CalendarState> = {}): CalendarState {
  return {
    calendars: [calendar(), wasteCalendar()],
    events: [weeklyEvent(), paper, glass],
    exceptions: [],
    statuses: [],
    wasteTypes: [
      wasteType(),
      wasteType({ id: PAPER_ID, name: 'Carta', icon: '📦', position: 1 }),
      wasteType({
        id: '48484848-4848-4848-8848-484848484848',
        name: 'Pile',
        icon: '🔋',
        position: 2,
      }),
    ],
    fields: [],
    sections: [],
    sectionItems: [],
    // The filter of the Calendars section does not hide collections here
    hidden: [wasteCalendar().id],
    realtime: 'live',
    loadError: null,
    ...changes,
  }
}

function show(route: Parameters<typeof WasteSection>[0]['route']) {
  render(
    <WasteSection userId="u1" householdId={HOUSE} route={route} members={[]} />,
  )
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  // Wednesday 6 January 2027, morning in Rome
  vi.setSystemTime(new Date('2027-01-06T08:00:00Z'))
  hook.state = state()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('WasteSection: overview', () => {
  it('today, tomorrow, the next collections and the next date of each type', () => {
    show({ name: 'waste' })
    const today = screen.getByRole('region', { name: /^Oggi/ })
    expect(within(today).getByText('Nessuna raccolta')).toBeTruthy()
    const tomorrow = screen.getByRole('region', {
      name: /^Domani si raccoglie/,
    })
    expect(within(tomorrow).getByText(/Vetro/)).toBeTruthy()
    expect(within(tomorrow).getByRole('link').getAttribute('href')).toBe(
      `#/differenziata/raccolta/${glass.id}/2027-01-07`,
    )

    const next = screen.getByRole('region', { name: 'Prossime raccolte' })
    expect(within(next).getByText(/martedì 12 gennaio/i)).toBeTruthy()
    expect(within(next).queryByText(/Pulizie/)).toBeNull()

    const types = screen.getByRole('region', { name: 'Tipi di rifiuto' })
    const links = within(types).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([
      expect.stringContaining('Prossima: Domani, giovedì 7 gennaio'),
      expect.stringContaining('Prossima: martedì 12 gennaio'),
      expect.stringContaining('Nessuna data in programma'),
    ])
  })

  it('a moved collection shows on its new day like any other', () => {
    hook.state = state({
      exceptions: [
        {
          id: '56565656-5656-4656-8656-565656565656',
          eventId: paper.id,
          occurrenceKey: '2027-01-12',
          action: 'moved',
          timing: {
            allDay: true,
            startDate: '2027-01-13',
            endDate: '2027-01-13',
          },
          updatedAt: '2027-01-01T00:00:00Z',
        },
      ],
    })
    show({ name: 'waste' })
    const next = screen.getByRole('region', { name: 'Prossime raccolte' })
    expect(within(next).queryByText(/martedì 12 gennaio/i)).toBeNull()
    const day = within(next).getByRole('region', {
      name: /mercoledì 13 gennaio/i,
    })
    expect(within(day).getByText(/Carta/)).toBeTruthy()
    expect(within(day).getByText('Tutto il giorno')).toBeTruthy()
    expect(screen.queryByText(/spostat/)).toBeNull()

    cleanup()
    show({ name: 'wasteType', typeId: PAPER_ID })
    const dates = screen.getByRole('region', { name: 'Prossime raccolte' })
    expect(within(dates).getAllByRole('link')[0]!.textContent).toBe(
      'mercoledì 13 gennaio',
    )
    expect(screen.queryByText(/spostat/)).toBeNull()
  })

  it('no rules yet: a hint on how to add them', () => {
    hook.state = state({ events: [weeklyEvent()] })
    show({ name: 'waste' })
    expect(screen.getByText(/Non ci sono ancora date di raccolta/)).toBeTruthy()
  })

  it('still loading: no page yet', () => {
    hook.state = state({ calendars: null })
    show({ name: 'waste' })
    expect(screen.getByText('Caricamento…')).toBeTruthy()
  })
})

describe('WasteSection: a type', () => {
  it('instructions, next dates, rules and "Aggiungi regola"', () => {
    show({ name: 'wasteType', typeId: GLASS_ID })
    expect(screen.getByText('Senza tappi')).toBeTruthy()
    expect(screen.getByText('Date scelte: gio 7 gen')).toBeTruthy()
    expect(
      screen
        .getByRole('link', { name: 'Aggiungi regola' })
        .getAttribute('href'),
    ).toBe(`#/differenziata/tipo/${GLASS_ID}/nuova-regola`)
  })

  it('a type deleted meanwhile', () => {
    show({ name: 'wasteType', typeId: '49494949-4949-4949-8949-494949494949' })
    expect(screen.getByText(/non esiste più/)).toBeTruthy()
  })

  it('a collection opens with its way back to the type', () => {
    show({ name: 'wasteEvent', eventId: paper.id, key: '2027-01-12' })
    expect(screen.getByRole('link', { name: '‹ Carta' })).toBeTruthy()
    expect(screen.getByText('Ogni settimana, mar')).toBeTruthy()
  })
})
