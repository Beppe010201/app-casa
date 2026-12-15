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
