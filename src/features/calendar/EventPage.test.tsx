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
import { newWasteRuleForm } from './eventFormState.ts'
import {
  chosenDatesEvent,
  field,
  GLASS_ID,
  PAPER_ID,
  wasteCalendar,
  wasteType,
} from './testing/fixtures.ts'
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

const templates = vi.hoisted(() => ({
  listAll: vi.fn(),
  create: vi.fn(),
  replaceContent: vi.fn(),
}))
vi.mock('@/data/templatesRepo.ts', () => ({ eventTemplatesRepo: templates }))
const fromTemplate = vi.hoisted(() => ({
  createEventFromTemplate: vi.fn(),
  linkEventTemplate: vi.fn(),
}))
vi.mock('@/features/templates/fromTemplate.ts', async (original) => ({
  ...(await original<typeof import('@/features/templates/fromTemplate.ts')>()),
  ...fromTemplate,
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
  kind: 'standard',
  ownerId: null,
  trackDone: true,
  templateId: null,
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
  rdates: null,
  wasteTypeId: null,
  isProject: false,
  customFields: {},
  templateId: null,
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
  rdates: null,
  wasteTypeId: null,
  isProject: false,
  customFields: {},
  templateId: null,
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
  templates.listAll.mockResolvedValue([])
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
        rdates: null,
        wasteTypeId: null,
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

describe('collections (Differenziata)', () => {
  const types = [
    wasteType(),
    wasteType({ id: PAPER_ID, name: 'Carta', icon: '📦', position: 1 }),
  ]
  const routes = {
    back: { name: 'wasteType', typeId: GLASS_ID } as const,
    backLabel: 'Vetro',
    event: (eventId: string, key: string | null) =>
      ({ name: 'wasteEvent', eventId, key }) as const,
  }

  it('a new rule on chosen dates: the type instead of title, calendar and color', async () => {
    actions.createEvent.mockResolvedValue([
      {
        table: 'events',
        kind: 'upsert',
        row: chosenDatesEvent(['2027-01-07'], { id: 'created' }),
      },
    ])
    render(
      <NewEventPage
        householdId={HOUSE}
        date={null}
        calendars={[chores, wasteCalendar()]}
        apply={vi.fn()}
        initialForm={newWasteRuleForm(
          '2027-01-04',
          wasteCalendar().id,
          GLASS_ID,
        )}
        wasteTypes={types}
        routes={routes}
      />,
    )
    expect(screen.queryByLabelText('Titolo')).toBeNull()
    expect(screen.queryByLabelText('Calendario')).toBeNull()
    expect(screen.getByRole('link', { name: '‹ Vetro' })).toBeTruthy()
    expect(
      (screen.getByLabelText('Tipo di rifiuto') as HTMLSelectElement).value,
    ).toBe(GLASS_ID)

    await userEvent.selectOptions(screen.getByLabelText('Si ripete'), 'dates')
    expect(screen.queryByLabelText('Inizio')).toBeNull()
    await userEvent.type(
      screen.getByLabelText('Aggiungi una data'),
      '2027-02-04',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Aggiungi' }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Togli lun 4 gen' }),
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Aggiungi regola' }),
    )
    expect(actions.createEvent).toHaveBeenCalledWith(
      HOUSE,
      expect.objectContaining({
        calendarId: wasteCalendar().id,
        wasteTypeId: GLASS_ID,
        title: '',
        color: null,
        rrule: null,
        rdates: ['2027-02-04'],
      }),
    )
    expect(nav.navigate).toHaveBeenCalledWith(
      { name: 'wasteEvent', eventId: 'created', key: null },
      { replace: true },
    )
  })

  it('"Date scelte" is not offered for ordinary events; the waste calendar is not among the calendars', () => {
    render(
      <NewEventPage
        householdId={HOUSE}
        date="2027-01-04"
        calendars={[chores, wasteCalendar()]}
        apply={vi.fn()}
      />,
    )
    const repeat = screen.getByLabelText('Si ripete') as HTMLSelectElement
    expect([...repeat.options].map((o) => o.value)).not.toContain('dates')
    const calendars = screen.getByLabelText('Calendario') as HTMLSelectElement
    expect([...calendars.options].map((o) => o.value)).toEqual([CAL])
  })

  function openGlass(dates: string[], key: string) {
    const glass = chosenDatesEvent(dates)
    render(
      <EventPage
        householdId={HOUSE}
        eventId={glass.id}
        occurrenceKey={key}
        rows={{
          calendars: [wasteCalendar()],
          events: [glass],
          exceptions: [],
          statuses: [],
        }}
        members={members}
        apply={vi.fn()}
        onToggleDone={vi.fn()}
        wasteTypes={types}
        routes={routes}
      />,
    )
    return glass
  }

  it('one of several dates: deleted alone or all; no "following"', async () => {
    const glass = openGlass(['2027-01-07', '2027-02-04'], '2027-01-07')
    expect(screen.getByText('Date scelte')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Elimina' }))
    expect(
      screen.queryByRole('button', { name: 'Questa e le successive' }),
    ).toBeNull()
    await userEvent.click(
      screen.getByRole('button', { name: 'Solo questa volta' }),
    )
    expect(actions.deleteEvent).toHaveBeenCalledWith(
      expect.objectContaining({ event: glass, scope: 'only' }),
    )
    expect(nav.navigate).toHaveBeenCalledWith(routes.back, { replace: true })
  })

  it('editing chosen dates saves the whole list, without asking', async () => {
    openGlass(['2027-01-07', '2027-02-04'], '2027-01-07')
    await userEvent.click(screen.getByRole('button', { name: 'Modifica' }))
    await userEvent.selectOptions(
      screen.getByLabelText('Tipo di rifiuto'),
      PAPER_ID,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Salva' }))
    expect(actions.saveEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        scope: 'all',
        values: expect.objectContaining({
          wasteTypeId: PAPER_ID,
          rdates: ['2027-01-07', '2027-02-04'],
        }),
      }),
    )
  })
})

describe('custom fields of the calendar', () => {
  const COST = field({ calendarId: CAL, required: true })
  const SITE = field({
    id: '81818181-8181-4181-8181-818181818181',
    calendarId: CAL,
    key: 'sito',
    label: 'Sito',
    type: 'link',
    options: {},
    position: 1,
  })
  const OTHER_CAL = field({
    id: '82828282-8282-4282-8282-828282828282',
    calendarId: '45454545-4545-4545-8545-454545454545',
    key: 'altro',
    label: 'Di un altro calendario',
    type: 'text',
    options: {},
  })

  it('a new event: the fields of the chosen calendar, required ones checked', async () => {
    actions.createEvent.mockResolvedValue([])
    render(
      <NewEventPage
        householdId={HOUSE}
        date="2027-01-04"
        calendars={[chores]}
        fields={[COST, SITE, OTHER_CAL]}
        apply={vi.fn()}
      />,
    )
    expect(screen.queryByLabelText('Di un altro calendario')).toBeNull()
    await userEvent.type(screen.getByLabelText('Titolo'), 'Caldaia')
    await userEvent.click(
      screen.getByRole('button', { name: 'Aggiungi evento' }),
    )
    expect(screen.getByText('Campo obbligatorio')).toBeTruthy()
    expect(actions.createEvent).not.toHaveBeenCalled()

    await userEvent.type(
      screen.getByLabelText('Costo (€, obbligatorio)'),
      '120,50',
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Aggiungi evento' }),
    )
    expect(actions.createEvent).toHaveBeenCalledWith(
      HOUSE,
      expect.objectContaining({ customFields: { costo: 120.5 } }),
    )
  })

  it('the event page shows the filled-in values', () => {
    const withValues = {
      ...single,
      customFields: { costo: 80, sito: 'https://example.com' },
    }
    render(
      <EventPage
        householdId={HOUSE}
        eventId="one"
        occurrenceKey={null}
        rows={{ ...rows, events: [withValues] }}
        fields={[COST, SITE]}
        members={members}
        apply={vi.fn()}
        onToggleDone={vi.fn()}
      />,
    )
    expect(screen.getByText('80 €')).toBeTruthy()
    expect(
      screen.getByRole('link', { name: 'https://example.com' }),
    ).toBeTruthy()
  })
})

describe('event templates', () => {
  const gym = {
    id: 't-gym',
    name: 'Palestra',
    description: null,
    content: {
      event: {
        title: 'Palestra',
        description: 'Borsa e asciugamano',
        color: null,
        calendarId: CAL,
        calendarName: 'Faccende',
        allDay: false,
        days: null,
        startTime: '18:00',
        minutes: 90,
        rrule: 'FREQ=WEEKLY;BYDAY=MO',
        isProject: false,
      },
      customFields: {},
      sections: [],
    },
    updatedAt: T,
  }

  it('"Parti da un modello" fills the form and saves linked to it', async () => {
    templates.listAll.mockResolvedValue([gym])
    fromTemplate.createEventFromTemplate.mockResolvedValue([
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
    await userEvent.selectOptions(
      await screen.findByLabelText('Parti da un modello'),
      't-gym',
    )
    expect((screen.getByLabelText('Titolo') as HTMLInputElement).value).toBe(
      'Palestra',
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Aggiungi evento' }),
    )
    expect(fromTemplate.createEventFromTemplate).toHaveBeenCalledWith({
      householdId: HOUSE,
      templateId: 't-gym',
      isProject: false,
      sections: [],
      values: expect.objectContaining({
        title: 'Palestra',
        calendarId: CAL,
        description: 'Borsa e asciugamano',
        rrule: 'FREQ=WEEKLY;BYDAY=MO',
        timing: {
          allDay: false,
          startAt: '2027-01-04T17:00:00.000Z',
          endAt: '2027-01-04T18:30:00.000Z',
          timezone: 'Europe/Rome',
        },
      }),
    })
    expect(actions.createEvent).not.toHaveBeenCalled()
  })

  it('without templates there is no picker', async () => {
    render(
      <NewEventPage
        householdId={HOUSE}
        date="2027-01-04"
        calendars={[chores]}
        apply={vi.fn()}
      />,
    )
    await Promise.resolve()
    expect(screen.queryByLabelText('Parti da un modello')).toBeNull()
  })

  it('"Salva come modello" saves the event and links it', async () => {
    templates.create.mockImplementation(
      (input: { name: string; content: unknown }) =>
        Promise.resolve({
          id: 't-new',
          name: input.name,
          description: null,
          content: input.content,
          updatedAt: T,
        }),
    )
    fromTemplate.linkEventTemplate.mockResolvedValue({
      table: 'events',
      kind: 'upsert',
      row: { ...weekly, templateId: 't-new' },
    })
    open('ev', '2027-01-04')
    await userEvent.click(
      await screen.findByRole('button', { name: 'Salva come modello' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Salva modello' }))
    expect(templates.create).toHaveBeenCalledWith({
      householdId: HOUSE,
      name: 'Pulizie',
      description: null,
      content: expect.objectContaining({
        event: expect.objectContaining({
          title: 'Pulizie',
          rrule: 'FREQ=WEEKLY;BYDAY=MO',
          isProject: false,
        }),
        sections: [],
      }),
    })
    expect(fromTemplate.linkEventTemplate).toHaveBeenCalledWith('ev', 't-new')
    expect(await screen.findByText('Modello “Pulizie” salvato.')).toBeTruthy()
  })

  it('"Aggiorna il modello" asks, then overwrites it', async () => {
    templates.listAll.mockResolvedValue([
      { ...gym, id: 't-old', name: 'Vecchio' },
    ])
    templates.replaceContent.mockResolvedValue({
      ...gym,
      id: 't-old',
      name: 'Vecchio',
    })
    render(
      <EventPage
        householdId={HOUSE}
        eventId="ev"
        occurrenceKey="2027-01-04"
        rows={{
          ...rows,
          events: rows.events.map((e) =>
            e.id === 'ev' ? { ...e, templateId: 't-old' } : e,
          ),
        }}
        members={members}
        apply={vi.fn()}
        onToggleDone={vi.fn()}
      />,
    )
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Aggiorna il modello “Vecchio”',
      }),
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Sì, sovrascrivi' }),
    )
    expect(templates.replaceContent).toHaveBeenCalledWith(
      't-old',
      expect.objectContaining({
        event: expect.objectContaining({ title: 'Pulizie' }),
      }),
    )
    expect(
      await screen.findByText('Modello “Vecchio” aggiornato.'),
    ).toBeTruthy()
  })
})
