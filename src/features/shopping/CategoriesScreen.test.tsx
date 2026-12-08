// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShoppingChange } from '@/data/shoppingRealtime.ts'
import type { ShoppingCategory } from '@/data/types.ts'
import { applyRowChange } from '@/lib/shopping/sync.ts'
import { CategoriesScreen } from './CategoriesScreen.tsx'

const repo = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  setPositions: vi.fn(),
  remove: vi.fn(),
}))
vi.mock('@/data/categoriesRepo.ts', () => ({ categoriesRepo: repo }))

const T = '2026-12-08T10:00:00.000Z'
const HOUSE = '33333333-3333-4333-8333-333333333333'
const category = (
  id: string,
  name: string,
  position: number,
  icon = '🥖',
): ShoppingCategory => ({
  id,
  name,
  icon,
  color: '#d97706',
  position,
  updatedAt: T,
})

const START = [
  category('a', 'Frutta', 0, '🥦'),
  category('b', 'Pane', 1, '🥖'),
  category('c', 'Carne', 2, '🥩'),
]

/** The screen with its data kept in state, as the real section does. */
function Harness() {
  const [rows, setRows] = useState(START)
  const apply = (change: ShoppingChange) => {
    if (change.table === 'categories') {
      setRows((current) => applyRowChange(current, change))
    }
  }
  return (
    <CategoriesScreen
      householdId={HOUSE}
      categories={rows}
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

describe('CategoriesScreen: order', () => {
  it('↑ moves a category, saves only the two positions that change, announces it', async () => {
    render(<Harness />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Sposta su: Carne' }),
    )
    expect(names()).toEqual(['Frutta', 'Carne', 'Pane'])
    expect(repo.setPositions).toHaveBeenCalledWith([
      { id: 'c', position: 1 },
      { id: 'b', position: 2 },
    ])
    expect(screen.getByRole('status').textContent).toBe(
      'Carne: posizione 2 di 3',
    )
  })

  it('the first cannot go up, the last cannot go down', () => {
    render(<Harness />)
    expect(
      screen.getByRole('button', { name: 'Sposta su: Frutta' }),
    ).toHaveProperty('disabled', true)
    expect(
      screen.getByRole('button', { name: 'Sposta giù: Carne' }),
    ).toHaveProperty('disabled', true)
  })

  it('from the keyboard the focus follows the moved row', async () => {
    render(<Harness />)
    screen.getByRole('button', { name: 'Sposta giù: Frutta' }).focus()
    await userEvent.keyboard('{Enter}')
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Sposta giù: Frutta' }),
    )
    // At the bottom ↓ is disabled: the focus goes to ↑ of the same row
    await userEvent.keyboard('{Enter}')
    expect(names()).toEqual(['Pane', 'Carne', 'Frutta'])
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Sposta su: Frutta' }),
    )
  })
})

describe('CategoriesScreen: add, change, delete', () => {
  it('a new category: name, emoji from the grid, color; saved after the others', async () => {
    repo.create.mockImplementation(async (input) => ({
      id: 'd',
      ...input,
      updatedAt: T,
    }))
    render(<Harness />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Nuova categoria' }),
    )
    const form = screen.getByRole('form', { name: 'Nuova categoria' })
    await userEvent.type(within(form).getByLabelText('Nome'), 'Gelati')
    await userEvent.type(within(form).getByLabelText('Cerca'), 'gelato')
    await userEvent.click(within(form).getByRole('radio', { name: 'gelato' }))
    await userEvent.click(within(form).getByRole('radio', { name: 'Viola' }))
    await userEvent.click(
      within(form).getByRole('button', { name: 'Aggiungi categoria' }),
    )
    expect(repo.create).toHaveBeenCalledWith({
      householdId: HOUSE,
      name: 'Gelati',
      icon: '🍦',
      color: '#9333ea',
      position: 3,
    })
    expect(names()).toEqual(['Frutta', 'Pane', 'Carne', 'Gelati'])
  })

  it('refuses a name already used and a missing emoji, without saving', async () => {
    render(<Harness />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Nuova categoria' }),
    )
    const form = screen.getByRole('form', { name: 'Nuova categoria' })
    await userEvent.type(within(form).getByLabelText('Nome'), 'pane')
    await userEvent.click(
      within(form).getByRole('button', { name: 'Aggiungi categoria' }),
    )
    expect(
      within(form).getByText('Esiste già una categoria con questo nome'),
    ).toBeTruthy()
    expect(within(form).getByText("Scegli un'emoji")).toBeTruthy()
    expect(repo.create).not.toHaveBeenCalled()
  })

  it('an emoji can be pasted; text that is not one emoji is refused', async () => {
    repo.update.mockImplementation(async (_id, changes) => ({
      ...START[1]!,
      ...changes,
      updatedAt: '2026-12-08T10:00:01.000Z',
    }))
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Modifica Pane' }))
    const form = screen.getByRole('form', { name: 'Modifica Pane' })
    const pasted = within(form).getByLabelText(
      "Oppure scrivi o incolla un'emoji",
    )
    await userEvent.type(pasted, 'ab{Enter}')
    expect(within(form).getByText('Scrivi una sola emoji')).toBeTruthy()
    await userEvent.clear(pasted)
    await userEvent.type(pasted, '🥯{Enter}')
    expect(within(form).getByText('Scelta: bagel')).toBeTruthy()
    // Enter in that field did not save the form
    expect(repo.update).not.toHaveBeenCalled()
    await userEvent.click(within(form).getByRole('button', { name: 'Salva' }))
    expect(repo.update).toHaveBeenCalledWith('b', {
      name: 'Pane',
      icon: '🥯',
      color: '#d97706',
    })
  })

  it('deleting asks first and says the items stay', async () => {
    repo.remove.mockResolvedValue(undefined)
    render(<Harness />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Modifica Carne' }),
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Elimina categoria' }),
    )
    expect(repo.remove).not.toHaveBeenCalled()
    expect(
      screen.getByRole('group', { name: 'Conferma eliminazione' }).textContent,
    ).toContain('Senza categoria')
    await userEvent.click(screen.getByRole('button', { name: 'Sì, elimina' }))
    expect(repo.remove).toHaveBeenCalledWith('c')
    expect(names()).toEqual(['Frutta', 'Pane'])
  })
})
