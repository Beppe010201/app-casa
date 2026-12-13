// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  Calendar,
  CalendarEvent,
  EventException,
  Member,
  OccurrenceStatus,
} from '@/data/types.ts'
import { EventPage, NewEventPage } from './EventPage.tsx'
import type { CalendarRows } from './occurrences.ts'

const nav = vi.hoisted(() => ({ navigate: vi.fn() }))
vi.mock('@/app/useRoute.ts', () => nav)

const actions = vi.hoisted(() => ({
  createEvent: vi.fn(),
  saveEvent: vi.fn(),
  deleteEvent: vi.fn(),
  restoreOccurrence: vi.fn(),
}))
vi.mock('./eventActions.ts', async (original) => ({
  ...(await original<typeof import('./eventActions.ts')>()),
  ...actions,
}))

const T = '2026-12-10T10:00:00.000Z'
const HOUSE = '33333333-3333-4333-8333-333333333333'
const CAL = '44444444-4444-4444-8444-444444444444'

const chores: Calendar = {
  id: CAL,
  name: 'Faccende',
  icon: '🧹',
  color: '#0d9488',
  position: 0,
  visibility: 'shared',
  ownerId: null,
  trackDone: true,
  updatedAt: T,
}

// Every Monday 09:00-10:00 from 4 Jan 2027
const weekly: CalendarEvent = {
  id: 'ev',
  calendarId: CAL,
  title: 'Pulizie',
  color: null,
  description: 'Bagno e cucina',
  timing: {
    allDay: false,
    startAt: '2027-01-04T08:00:00.000Z',
    endAt: '2027-01-04T09:00:00.000Z',
    timezone: 'Europe/Rome',
  },
  rrule: 'FREQ=WEEKLY;BYDAY=MO',
  createdAt: T,
  updatedAt: T,
}

const single: CalendarEvent = {
  id: 'one',
  calendarId: CAL,
  title: 'Idraulico',
  color: null,
  description: null,
  timing: { allDay: true, startDate: '2027-01-07', endDate: '2027-01-07' },
  rrule: null,
  createdAt: T,
  updatedAt: T,
}

const done: OccurrenceStatus = {
  id: 's',
  eventId: 'ev',
  occurrenceKey: '2027-01-11',
  done: true,
  doneBy: 'u2',
  doneAt: T,
  updatedAt: T,
}

const moved: EventException = {
  id: 'x',
  eventId: 'ev',
  occurrenceKey: '2027-01-18',
  action: 'moved',
  timing: {
    allDay: false,
    startAt: '2027-01-19T17:00:00.000Z',
    endAt: '2027-01-19T18:00:00.000Z',
    timezone: 'Europe/Rome',
  },
  updatedAt: T,
}

const rows: CalendarRows = {
  calendars: [chores],
  events: [weekly, single],
  exceptions: [moved],
  statuses: [done],
}

const members: Member[] = [
  { userId: 'u1', role: 'owner', displayName: 'Prova Uno' },
  { userId: 'u2', role: 'owner', displayName: 'Prova Due' },
]

function open(eventId: string, key: string | null, onToggleDone = vi.fn()) {
  render(
    <EventPage
      householdId={HOUSE}
      eventId={eventId}
      occurrenceKey={key}
      rows={rows}
      members={members}
      apply={vi.fn()}
      onToggleDone={onToggleDone}
    />,
  )
  return onToggleDone
}

beforeEach(() => {
  vi.resetAllMocks()
  actions.saveEvent.mockResolvedValue([])
  actions.deleteEvent.mockResolvedValue([])
  actions.restoreOccurrence.mockResolvedValue([])
})
afterEach(cleanup)

describe('NewEventPage', () => {
  it('describes the repetition while typing and creates the event', async () => {
    actions.createEvent.mockResolvedValue([
      { table: 'events', kind: 'upsert', row: { ...weekly, id: 'created' } },
    ])
    render(
      <NewEventPage
        householdId={HOUSE}
        date="2027-01-04"
        calendars={[chores]}
        apply={vi.fn()}
      />,
    )
    await userEvent.type(screen.getByLabelText('Titolo'), 'Pulizie')
    await userEvent.selectOptions(screen.getByLabelText('Si ripete'), 'weekly')
    expect(screen.getByRole('status').textContent).toMatch(/^Ogni settimana/)
    await userEvent.click(
      screen.getByRole('button', { name: 'Aggiungi evento' }),
    )
    expect(actions.createEvent).toHaveBeenCalledWith(
      HOUSE,
      expect.objectContaining({
        title: 'Pulizie',
        calendarId: CAL,
        rrule: 'FREQ=WEEKLY;BYDAY=MO',
      }),
    )
    expect(nav.navigate).toHaveBeenCalledWith(
      { name: 'event', eventId: 'created', key: null },
      { replace: true },
    )
  })

  it('color: the calendar one at first, a palette color can be chosen', async () => {
    actions.createEvent.mockResolvedValue([
      { table: 'events', kind: 'upsert', row: { ...single, id: 'created' } },
    ])
    render(
      <NewEventPage
        householdId={HOUSE}
        date="2027-01-04"
        calendars={[chores]}
        apply={vi.fn()}
      />,
    )
    const colors = screen.getByRole('radiogroup', { name: 'Colori' })
    expect(
      within(colors)
        .getByRole('radio', { name: 'Come il calendario (Verde acqua)' })
        .getAttribute('aria-checked'),
    ).toBe('true')
    await userEvent.click(within(colors).getByRole('radio', { name: 'Rosso' }))
    await userEvent.type(screen.getByLabelText('Titolo'), 'Dentista')
    await userEvent.click(
      screen.getByRole('button', { name: 'Aggiungi evento' }),
    )
    expect(actions.createEvent).toHaveBeenCalledWith(
      HOUSE,
      expect.objectContaining({ title: 'Dentista', color: '#dc2626' }),
    )
  })

  it('does not save without a title', async () => {
    render(
      <NewEventPage
        householdId={HOUSE}
        date="2027-01-04"
        calendars={[chores]}
        apply={vi.fn()}
      />,
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Aggiungi evento' }),
    )
    expect(actions.createEvent).not.toHaveBeenCalled()
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0)
  })

  it('sends to the settings when there is no calendar', () => {
    render(
      <NewEventPage
        householdId={HOUSE}
        date={null}
        calendars={[]}
        apply={vi.fn()}
      />,
    )
    expect(
      screen
        .getByRole('link', { name: 'Vai a Impostazioni → Calendari' })
        .getAttribute('href'),
    ).toBe('#/impostazioni/calendari')
  })
})

describe('EventPage', () => {
  it('shows the occurrence, the repetition and who marked it done', async () => {
    const onToggleDone = open('ev', '2027-01-11')
    expect(screen.getByRole('heading', { name: 'Pulizie' })).toBeTruthy()
    expect(screen.getByText('lun 11 gen, 09:00–10:00')).toBeTruthy()
    expect(screen.getByText(/^Ogni settimana/)).toBeTruthy()
    expect(screen.getByText('Bagno e cucina')).toBeTruthy()
    expect(
      screen.getByText('Segnato da Prova Due, gio 10 dic alle 11:00'),
    ).toBeTruthy()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Fatto' }))
    expect(onToggleDone).toHaveBeenCalledWith(
      expect.objectContaining({ key: '2027-01-11' }),
      false,
    )
  })

  it('opens the first occurrence when no day is given', () => {
    open('ev', null)
    expect(screen.getByText('lun 4 gen, 09:00–10:00')).toBeTruthy()
  })

  it('says when the event or the occurrence is gone', () => {
    open('missing', null)
    expect(screen.getByText(/non esiste più/)).toBeTruthy()
    cleanup()
    open('ev', '2027-01-05')
    expect(screen.getByText(/non c’è più/)).toBeTruthy()
  })

  it('a repeating event asks which occurrences to change', async () => {
    open('ev', '2027-01-11')
    await userEvent.click(screen.getByRole('button', { name: 'Modifica' }))
    const title = screen.getByLabelText('Titolo')
    await userEvent.clear(title)
    await userEvent.type(title, 'Pulizie grandi')
    await userEvent.click(screen.getByRole('button', { name: 'Salva' }))
    const choice = screen.getByRole('group', {
      name: 'Quali ripetizioni vuoi modificare?',
    })
    await userEvent.click(
      within(choice).getByRole('button', { name: 'Questa e le successive' }),
    )
    expect(actions.saveEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        scope: 'following',
        opened: expect.objectContaining({ key: '2027-01-11' }),
        values: expect.objectContaining({ title: 'Pulizie grandi' }),
      }),
    )
  })

  it('an event with its own color: shown, and back to the calendar one', async () => {
    render(
      <EventPage
        householdId={HOUSE}
        eventId="one"
        occurrenceKey={null}
        rows={{ ...rows, events: [{ ...single, color: '#dc2626' }] }}
        members={members}
        apply={vi.fn()}
        onToggleDone={vi.fn()}
      />,
    )
    const heading = screen.getByRole('heading', { name: 'Idraulico' })
    expect(
      heading.nextElementSibling!.querySelector('span')!.className,
    ).toContain('bg-[#dc2626]')
    await userEvent.click(screen.getByRole('button', { name: 'Modifica' }))
    const colors = screen.getByRole('radiogroup', { name: 'Colori' })
    expect(
      within(colors)
        .getByRole('radio', { name: 'Rosso' })
        .getAttribute('aria-checked'),
    ).toBe('true')
    await userEvent.click(
      within(colors).getByRole('radio', { name: /^Come il calendario/ }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Salva' }))
    expect(actions.saveEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        scope: 'all',
        values: expect.objectContaining({ color: null }),
      }),
    )
  })

  it('"Solo questa volta" is not offered when the repetition changes', async () => {
    open('ev', '2027-01-11')
    await userEvent.click(screen.getByRole('button', { name: 'Modifica' }))
    await userEvent.selectOptions(screen.getByLabelText('Si ripete'), 'daily')
    await userEvent.click(screen.getByRole('button', { name: 'Salva' }))
    const choice = screen.getByRole('group', {
      name: 'Quali ripetizioni vuoi modificare?',
    })
    expect(
      within(choice).queryByRole('button', { name: 'Solo questa volta' }),
    ).toBeNull()
    expect(within(choice).getByText(/Hai cambiato la ripetizione/)).toBeTruthy()
  })

  it('a moved occurrence can go back to the series time', async () => {
    open('ev', '2027-01-18')
    expect(screen.getByText('Questa volta, invece di lun 18 gen')).toBeTruthy()
    await userEvent.click(
      screen.getByRole('button', { name: 'Rimetti all’orario della serie' }),
    )
    expect(actions.restoreOccurrence).toHaveBeenCalledWith(moved)
  })

  it('a single event is deleted after a confirmation', async () => {
    open('one', null)
    expect(screen.getByText('gio 7 gen, tutto il giorno')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Elimina' }))
    const confirm = screen.getByRole('group', {
      name: 'Conferma eliminazione',
    })
    await userEvent.click(
      within(confirm).getByRole('button', { name: 'Sì, elimina' }),
    )
    expect(actions.deleteEvent).toHaveBeenCalledWith(
      expect.objectContaining({ scope: 'all' }),
    )
    expect(nav.navigate).toHaveBeenCalledWith(
      { name: 'calendar', view: 'agenda', date: null },
      { replace: true },
    )
  })
})
