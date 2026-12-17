// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CalendarChange } from '@/data/calendarRealtime.ts'
import type { Calendar, CalendarEvent } from '@/data/types.ts'
import { applyRowChange } from '@/lib/shopping/sync.ts'
import { CalendarsScreen } from './CalendarsScreen.tsx'

const repo = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  setPositions: vi.fn(),
  remove: vi.fn(),
}))
vi.mock('@/data/calendarsRepo.ts', () => ({ calendarsRepo: repo }))

const templates = vi.hoisted(() => ({
  listAll: vi.fn(),
  create: vi.fn(),
  replaceContent: vi.fn(),
}))
vi.mock('@/data/templatesRepo.ts', () => ({
  calendarTemplatesRepo: templates,
}))
const fromTemplate = vi.hoisted(() => ({
  createCalendarFromTemplate: vi.fn(),
  linkCalendarTemplate: vi.fn(),
}))
vi.mock('@/features/templates/fromTemplate.ts', () => fromTemplate)

const T = '2026-12-10T10:00:00.000Z'
const HOUSE = '33333333-3333-4333-8333-333333333333'

const calendar = (
  id: string,
  name: string,
  position: number,
  extra: Partial<Calendar> = {},
): Calendar => ({
  id,
  name,
  icon: '📅',
  color: '#0d9488',
  position,
  visibility: 'shared',
  kind: 'standard',
  ownerId: null,
  trackDone: false,
  templateId: null,
  updatedAt: T,
  ...extra,
})

const START = [
  calendar('a', 'Casa', 0),
  calendar('b', 'Lavoro', 1, {
    visibility: 'private',
    kind: 'standard',
    ownerId: 'u1',
    trackDone: true,
  }),
]

const event = (id: string, calendarId: string): CalendarEvent => ({
  id,
  calendarId,
  title: id,
  color: null,
  description: null,
  timing: { allDay: true, startDate: '2027-01-04', endDate: '2027-01-04' },
  rrule: null,
  rdates: null,
  wasteTypeId: null,
  isProject: false,
  customFields: {},
  templateId: null,
  createdAt: T,
  updatedAt: T,
})

function Harness() {
  const [rows, setRows] = useState(START)
  const apply = (change: CalendarChange) => {
    if (change.table === 'calendars') {
      setRows((current) => applyRowChange(current, change))
    }
  }
  return (
    <CalendarsScreen
      householdId={HOUSE}
      calendars={rows}
      events={[event('e1', 'a'), event('e2', 'a'), event('e3', 'b')]}
      apply={apply}
      reload={() => {}}
    />
  )
}

const names = () =>
  screen
    .getAllByRole('button', { name: /^Modifica / })
    .map((button) =>
      button.getAttribute('aria-label')!.replace('Modifica ', ''),
    )

beforeEach(() => {
  vi.resetAllMocks()
  repo.setPositions.mockResolvedValue(undefined)
  templates.listAll.mockResolvedValue([])
})
afterEach(cleanup)

describe('CalendarsScreen', () => {
  it('shows who sees each calendar and the "done" option', () => {
    render(<Harness />)
    expect(screen.getByText('Condiviso')).toBeTruthy()
    expect(screen.getByText('Personale · eventi da spuntare')).toBeTruthy()
  })

  it('↓ moves a calendar and saves the positions', async () => {
    render(<Harness />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Sposta giù: Casa' }),
    )
    expect(names()).toEqual(['Lavoro', 'Casa'])
    const saved = repo.setPositions.mock.calls[0]![0] as unknown[]
    expect(saved).toHaveLength(2)
    expect(saved).toEqual(
      expect.arrayContaining([
        { id: 'a', position: 1 },
        { id: 'b', position: 0 },
      ]),
    )
  })

  it('adds a calendar with the chosen options', async () => {
    repo.create.mockImplementation(async (input) =>
      calendar('c', input.name, input.position, {
        icon: input.icon,
        visibility: input.visibility,
        kind: 'standard',
        trackDone: input.trackDone,
      }),
    )
    render(<Harness />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Nuovo calendario' }),
    )
    const form = screen.getByRole('form', { name: 'Nuovo calendario' })
    await userEvent.type(within(form).getByLabelText('Nome'), 'Medici')
    await userEvent.click(within(form).getByRole('radio', { name: 'dentista' }))
    await userEvent.click(within(form).getByLabelText(/Personale/))
    await userEvent.click(within(form).getByLabelText(/Eventi da spuntare/))
    await userEvent.click(
      within(form).getByRole('button', { name: 'Aggiungi calendario' }),
    )
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        householdId: HOUSE,
        name: 'Medici',
        icon: '🦷',
        visibility: 'private',
        trackDone: true,
        position: 2,
      }),
    )
    expect(names()).toEqual(['Casa', 'Lavoro', 'Medici'])
    expect(screen.getByRole('status').textContent).toBe(
      'Calendario Medici aggiunto',
    )
  })

  it('refuses a name already used', async () => {
    render(<Harness />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Nuovo calendario' }),
    )
    const form = screen.getByRole('form', { name: 'Nuovo calendario' })
    await userEvent.type(within(form).getByLabelText('Nome'), 'casa')
    await userEvent.click(
      within(form).getByRole('button', { name: 'Aggiungi calendario' }),
    )
    expect(repo.create).not.toHaveBeenCalled()
  })

  it('warns when a shared calendar becomes personal', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Modifica Casa' }))
    const form = screen.getByRole('form', { name: 'Modifica Casa' })
    expect(within(form).queryByText(/non vedrà più/)).toBeNull()
    await userEvent.click(within(form).getByLabelText(/Personale/))
    expect(within(form).getByText(/non vedrà più/)).toBeTruthy()
  })

  it('says how many events go away before deleting', async () => {
    repo.remove.mockResolvedValue(undefined)
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Modifica Casa' }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Elimina calendario' }),
    )
    const confirm = screen.getByRole('group', {
      name: 'Conferma eliminazione',
    })
    expect(confirm.textContent).toContain(
      'Verranno eliminati anche i suoi 2 eventi.',
    )
    await userEvent.click(
      within(confirm).getByRole('button', { name: 'Sì, elimina' }),
    )
    expect(repo.remove).toHaveBeenCalledWith('a')
    expect(names()).toEqual(['Lavoro'])
  })

  it('a shared calendar keeps its projects; the events are read again after', async () => {
    repo.remove.mockResolvedValue(undefined)
    const reload = vi.fn()
    render(
      <CalendarsScreen
        householdId={HOUSE}
        calendars={START}
        events={[
          event('e1', 'a'),
          { ...event('p1', 'a'), isProject: true },
          { ...event('p2', 'b'), isProject: true },
        ]}
        apply={() => {}}
        reload={reload}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Modifica Casa' }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Elimina calendario' }),
    )
    const confirm = screen.getByRole('group', {
      name: 'Conferma eliminazione',
    })
    expect(confirm.textContent).toContain(
      'Verrà eliminato anche il suo evento. Il suo progetto resta, senza calendario, con sezioni e voci.',
    )
    await userEvent.click(
      within(confirm).getByRole('button', { name: 'Sì, elimina' }),
    )
    expect(reload).toHaveBeenCalled()
  })

  it('a personal calendar deletes its projects too, and says so', async () => {
    render(
      <CalendarsScreen
        householdId={HOUSE}
        calendars={START}
        events={[{ ...event('p2', 'b'), isProject: true }]}
        apply={() => {}}
        reload={() => {}}
      />,
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Modifica Lavoro' }),
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Elimina calendario' }),
    )
    expect(
      screen.getByRole('group', { name: 'Conferma eliminazione' }).textContent,
    ).toContain(
      'Verrà eliminato anche il suo evento. È un calendario personale: anche il progetto viene eliminato, con sezioni e voci.',
    )
  })
  it('the Differenziata calendar: always shared, no delete', async () => {
    render(
      <CalendarsScreen
        householdId={HOUSE}
        calendars={[calendar('w', 'Differenziata', 0, { kind: 'waste' })]}
        events={[]}
        apply={() => {}}
        reload={() => {}}
      />,
    )
    expect(screen.getByText('Differenziata · Condiviso')).toBeTruthy()
    await userEvent.click(
      screen.getByRole('button', { name: 'Modifica Differenziata' }),
    )
    const form = screen.getByRole('form', { name: 'Modifica Differenziata' })
    expect(within(form).queryByLabelText(/Personale/)).toBeNull()
    expect(
      within(form).queryByRole('button', { name: 'Elimina calendario' }),
    ).toBeNull()
    expect(within(form).getByLabelText(/Eventi da spuntare/)).toBeTruthy()
  })
})

describe('calendar templates', () => {
  const fixes = {
    id: 't-fix',
    name: 'Manutenzioni',
    description: null,
    content: {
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
    },
    updatedAt: T,
  }

  it('"Nuovo calendario da modello": template, name and who sees it', async () => {
    templates.listAll.mockResolvedValue([fixes])
    fromTemplate.createCalendarFromTemplate.mockResolvedValue([
      {
        table: 'calendars',
        kind: 'upsert',
        row: calendar('c', 'Manutenzioni auto', 2, { templateId: 't-fix' }),
      },
    ])
    render(<Harness />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Nuovo calendario da modello' }),
    )
    const form = await screen.findByRole('form', {
      name: 'Nuovo calendario da modello',
    })
    await userEvent.selectOptions(
      within(form).getByLabelText('Modello'),
      't-fix',
    )
    expect(within(form).getByText('Campi: Costo.')).toBeTruthy()
    const name = within(form).getByLabelText('Nome') as HTMLInputElement
    expect(name.value).toBe('Manutenzioni')
    await userEvent.clear(name)
    await userEvent.type(name, 'Manutenzioni auto')
    await userEvent.selectOptions(
      within(form).getByLabelText('Chi lo vede'),
      'private',
    )
    await userEvent.click(
      within(form).getByRole('button', { name: 'Crea calendario' }),
    )
    expect(fromTemplate.createCalendarFromTemplate).toHaveBeenCalledWith({
      householdId: HOUSE,
      templateId: 't-fix',
      content: fixes.content,
      name: 'Manutenzioni auto',
      visibility: 'private',
      position: 2,
    })
    expect(names()).toEqual(['Casa', 'Lavoro', 'Manutenzioni auto'])
  })

  it('refuses the name of a calendar already there', async () => {
    templates.listAll.mockResolvedValue([fixes])
    render(<Harness />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Nuovo calendario da modello' }),
    )
    const form = await screen.findByRole('form', {
      name: 'Nuovo calendario da modello',
    })
    await userEvent.selectOptions(
      within(form).getByLabelText('Modello'),
      't-fix',
    )
    const name = within(form).getByLabelText('Nome')
    await userEvent.clear(name)
    await userEvent.type(name, 'casa')
    await userEvent.click(
      within(form).getByRole('button', { name: 'Crea calendario' }),
    )
    expect(fromTemplate.createCalendarFromTemplate).not.toHaveBeenCalled()
    expect(
      within(form).getByText('Esiste già un calendario con questo nome'),
    ).toBeTruthy()
  })

  it('"Salva come modello" from the editor of a calendar', async () => {
    templates.create.mockImplementation(
      (input: { name: string; content: unknown }) =>
        Promise.resolve({
          ...fixes,
          id: 't-new',
          name: input.name,
          content: input.content,
        }),
    )
    fromTemplate.linkCalendarTemplate.mockResolvedValue({
      table: 'calendars',
      kind: 'upsert',
      row: calendar('b', 'Lavoro', 1, { templateId: 't-new' }),
    })
    render(<Harness />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Modifica Lavoro' }),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'Salva come modello' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Salva modello' }))
    expect(templates.create).toHaveBeenCalledWith({
      householdId: HOUSE,
      name: 'Lavoro',
      description: null,
      content: {
        calendar: { icon: '📅', color: '#0d9488', trackDone: true },
        fields: [],
      },
    })
    expect(fromTemplate.linkCalendarTemplate).toHaveBeenCalledWith('b', 't-new')
  })
})
