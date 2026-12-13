// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CalendarChange } from '@/data/calendarRealtime.ts'
import type { CalendarEvent, WasteType } from '@/data/types.ts'
import {
  chosenDatesEvent,
  GLASS_ID,
  PAPER_ID,
  wasteType,
} from '@/features/calendar/testing/fixtures.ts'
import { applyRowChange } from '@/lib/shopping/sync.ts'
import { WasteTypesScreen } from './WasteTypesScreen.tsx'

const repo = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  setPositions: vi.fn(),
  remove: vi.fn(),
}))
vi.mock('@/data/wasteTypesRepo.ts', () => ({ wasteTypesRepo: repo }))

const HOUSE = '33333333-3333-4333-8333-333333333333'
const START = [
  wasteType(),
  wasteType({ id: PAPER_ID, name: 'Carta', icon: '📦', position: 1 }),
]
const RULES = [
  chosenDatesEvent(['2027-01-07']),
  chosenDatesEvent(['2027-02-04'], { id: 'second' }),
]

let changes: CalendarChange[] = []

function Harness() {
  const [types, setTypes] = useState<WasteType[]>(START)
  const [events, setEvents] = useState<CalendarEvent[]>(RULES)
  const apply = (change: CalendarChange) => {
    changes.push(change)
    if (change.table === 'wasteTypes') {
      setTypes((current) => applyRowChange(current, change))
    }
    if (change.table === 'events') {
      setEvents((current) => applyRowChange(current, change))
    }
  }
  return (
    <WasteTypesScreen
      householdId={HOUSE}
      wasteTypes={types}
      events={events}
      apply={apply}
      reload={() => {}}
    />
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  changes = []
  repo.setPositions.mockResolvedValue(undefined)
  repo.remove.mockResolvedValue(undefined)
})
afterEach(cleanup)

describe('WasteTypesScreen', () => {
  it('lists the types with their rules', () => {
    render(<Harness />)
    expect(screen.getByText('2 regole di raccolta')).toBeTruthy()
    expect(screen.getByText('Nessuna data di raccolta')).toBeTruthy()
  })

  it('a new type: name, emoji, instructions; a used name is refused', async () => {
    repo.create.mockImplementation(async (input) =>
      wasteType({ ...input, id: 'new' }),
    )
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Nuovo tipo' }))
    const form = screen.getByRole('form', { name: 'Nuovo tipo' })
    await userEvent.type(within(form).getByLabelText('Nome'), 'carta ')
    await userEvent.click(within(form).getAllByRole('radio')[0]!)
    await userEvent.click(
      within(form).getByRole('button', { name: 'Aggiungi tipo' }),
    )
    expect(
      within(form).getByText('Esiste già un tipo di rifiuto con questo nome'),
    ).toBeTruthy()
    expect(repo.create).not.toHaveBeenCalled()

    await userEvent.clear(within(form).getByLabelText('Nome'))
    await userEvent.type(within(form).getByLabelText('Nome'), 'Pile')
    await userEvent.type(
      within(form).getByLabelText('Istruzioni'),
      'Nei contenitori dei negozi',
    )
    await userEvent.click(
      within(form).getByRole('button', { name: 'Aggiungi tipo' }),
    )
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        householdId: HOUSE,
        name: 'Pile',
        instructions: 'Nei contenitori dei negozi',
        position: 2,
      }),
    )
  })

  it('a new name reaches its collections at once', async () => {
    repo.update.mockImplementation(async (id, input) =>
      wasteType({ id, ...input }),
    )
    render(<Harness />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Modifica Vetro' }),
    )
    const form = screen.getByRole('form', { name: 'Modifica Vetro' })
    await userEvent.clear(within(form).getByLabelText('Nome'))
    await userEvent.type(within(form).getByLabelText('Nome'), 'Vetro e lattine')
    await userEvent.click(within(form).getByRole('button', { name: 'Salva' }))
    const renamed = changes.filter(
      (change) =>
        change.table === 'events' &&
        change.kind === 'upsert' &&
        change.row.title === 'Vetro e lattine',
    )
    expect(renamed).toHaveLength(2)
  })

  it('deleting a type says how many rules go with it', async () => {
    render(<Harness />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Modifica Vetro' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Elimina tipo' }))
    expect(
      screen.getByText(/Verranno eliminate anche le sue 2 regole di raccolta/),
    ).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Sì, elimina' }))
    expect(repo.remove).toHaveBeenCalledWith(GLASS_ID)
    expect(changes).toEqual(
      expect.arrayContaining([
        { table: 'wasteTypes', kind: 'delete', id: GLASS_ID },
        { table: 'events', kind: 'delete', id: 'second' },
      ]),
    )
    expect(screen.queryByRole('button', { name: 'Modifica Vetro' })).toBeNull()
  })

  it('↓ moves a type and saves the positions', async () => {
    render(<Harness />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Sposta giù: Vetro' }),
    )
    expect(repo.setPositions).toHaveBeenCalledWith(
      expect.arrayContaining([
        { id: GLASS_ID, position: 1 },
        { id: PAPER_ID, position: 0 },
      ]),
    )
  })
})
