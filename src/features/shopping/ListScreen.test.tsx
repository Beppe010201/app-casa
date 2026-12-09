// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from '@/data/errors.ts'
import type { ShoppingChange } from '@/data/shoppingRealtime.ts'
import type { ListItem } from '@/data/types.ts'
import { applyRowChange } from '@/lib/shopping/sync.ts'
import { ListScreen } from './ListScreen.tsx'
import {
  BREAD,
  BREAD_ID,
  DAIRY,
  DAIRY_ID,
  HOUSE,
  item,
  list,
  T,
} from './testing/fixtures.ts'

const items = vi.hoisted(() => ({
  setChecked: vi.fn(),
  removeChecked: vi.fn(),
  add: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}))
vi.mock('@/data/listItemsRepo.ts', () => ({ listItemsRepo: items }))
const templates = vi.hoisted(() => ({ listAll: vi.fn() }))
vi.mock('@/data/templatesRepo.ts', () => ({ templatesRepo: templates }))

const LATER = '2026-12-09T10:05:00.000Z'

const START = [
  item('i1', 'Latte', { categoryId: DAIRY_ID, quantity: 2, unit: 'l' }),
  item('i2', 'Yogurt', { categoryId: DAIRY_ID }),
  item('i3', 'Pane', { categoryId: BREAD_ID, note: 'Integrale' }),
  item('i4', 'Spugne'),
]

const reload = vi.fn()

/** The screen with its items kept in state, as the real section does. */
function Harness({ start }: { start: ListItem[] | null }) {
  const [rows, setRows] = useState(start)
  const apply = (change: ShoppingChange) => {
    if (change.table === 'items') {
      setRows((current) => current && applyRowChange(current, change))
    }
  }
  return (
    <ListScreen
      householdId={HOUSE}
      list={list()}
      categories={[DAIRY, BREAD]}
      products={[]}
      items={rows}
      apply={apply}
      reload={reload}
    />
  )
}

const show = (start: ListItem[] | null = START) =>
  render(<Harness start={start} />)

/** Names in a category, in the order shown. */
const namesIn = (title: string) =>
  within(screen.getByRole('region', { name: title }))
    .getAllByRole('checkbox')
    .map((box) => box.closest('label')!.textContent)

beforeEach(() => {
  vi.resetAllMocks()
  templates.listAll.mockResolvedValue([])
})
afterEach(cleanup)

describe('ListScreen', () => {
  it('groups the items by category in the house order, "Senza categoria" last', () => {
    show()
    expect(
      screen.getAllByRole('region').map((r) => r.getAttribute('aria-label')),
    ).toEqual(['Pane', 'Latticini', 'Senza categoria'])
    expect(namesIn('Latticini')).toEqual(['Latte · 2 l', 'Yogurt'])
    expect(namesIn('Pane')).toEqual(['PaneIntegrale'])
  })

  it('a check is shown at once, saved, and goes to the bottom of its category', async () => {
    items.setChecked.mockImplementation(
      async (id: string, checked: boolean) => ({
        ...START.find((row) => row.id === id)!,
        checked,
        checkedAt: LATER,
        checkedBy: 'someone',
        updatedAt: LATER,
      }),
    )
    show()
    const milk = screen.getByRole('checkbox', { name: /^Latte/ })
    await userEvent.click(milk)
    expect(items.setChecked).toHaveBeenCalledWith('i1', true)
    expect((milk as HTMLInputElement).checked).toBe(true)
    expect(namesIn('Latticini')).toEqual(['Yogurt', 'Latte · 2 l'])
    expect(
      within(screen.getByRole('region', { name: 'Latticini' })).getByText(
        '1/2',
      ),
    ).toBeTruthy()
  })

  it('a check that cannot be saved shows the error and reads the list again', async () => {
    items.setChecked.mockRejectedValue(new DataError('network'))
    show()
    await userEvent.click(screen.getByRole('checkbox', { name: /^Yogurt/ }))
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /Connessione assente/,
    )
    expect(reload).toHaveBeenCalled()
  })

  it('"Togli i presi" asks first, then deletes only the checked items', async () => {
    items.removeChecked.mockResolvedValue(undefined)
    show([
      ...START.slice(0, 3),
      item('i4', 'Spugne', { checked: true, checkedAt: T }),
      item('i5', 'Sale', { checked: true, checkedAt: T }),
    ])
    await userEvent.click(
      screen.getByRole('button', { name: 'Togli i presi (2)' }),
    )
    const confirm = screen.getByRole('group', {
      name: 'Conferma: togli i presi',
    })
    expect(confirm.textContent).toContain('Eliminare le 2 voci prese?')
    expect(confirm.textContent).toContain('I suggerimenti dei prodotti restano')

    await userEvent.click(within(confirm).getByRole('button', { name: 'No' }))
    expect(items.removeChecked).not.toHaveBeenCalled()

    await userEvent.click(
      screen.getByRole('button', { name: 'Togli i presi (2)' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Sì, togli' }))
    expect(items.removeChecked).toHaveBeenCalledWith(list().id, ['i4', 'i5'])
    expect(reload).toHaveBeenCalled()
  })

  it('no "Togli i presi" when nothing is checked', () => {
    show()
    expect(screen.queryByRole('button', { name: /Togli i presi/ })).toBeNull()
  })

  it('the pencil opens the editor of that item only', async () => {
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Modifica Pane' }))
    expect(screen.getByRole('form', { name: 'Modifica Pane' })).toBeTruthy()
    expect(screen.getAllByRole('form', { name: /^Modifica/ })).toHaveLength(1)
  })

  it('empty list and list being read', () => {
    show([])
    expect(screen.getByText('La lista è vuota.')).toBeTruthy()
    cleanup()
    show(null)
    expect(screen.getByText('Caricamento…').getAttribute('role')).toBe('status')
  })

  it('"Gestisci" opens the settings of the list', async () => {
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Gestisci' }))
    expect(screen.getByLabelText('Nome della lista')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Gestisci' })).toBeNull()
  })
})
