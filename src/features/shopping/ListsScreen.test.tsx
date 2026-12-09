// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from '@/data/errors.ts'
import type { ShoppingList } from '@/data/types.ts'
import { ListsScreen } from './ListsScreen.tsx'
import { HOUSE, list } from './testing/fixtures.ts'

const repo = vi.hoisted(() => ({ create: vi.fn() }))
vi.mock('@/data/listsRepo.ts', () => ({ listsRepo: repo }))
const templates = vi.hoisted(() => ({ listAll: vi.fn() }))
vi.mock('@/data/templatesRepo.ts', () => ({ templatesRepo: templates }))
const route = vi.hoisted(() => ({ navigate: vi.fn() }))
vi.mock('@/app/useRoute.ts', () => route)

const L1 = '11111111-1111-4111-8111-111111111111'
const L2 = '22222222-2222-4222-8222-222222222222'
const L3 = '55555555-5555-4555-8555-555555555555'
const NEW = '99999999-9999-4999-8999-999999999999'

const LISTS: ShoppingList[] = [
  list({ id: L1, name: 'Spesa', position: 1 }),
  list({ id: L2, name: 'Casa', position: 0 }),
  list({ id: L3, name: 'Natale', archived: true }),
]

const apply = vi.fn()

function show(lists: ShoppingList[] = LISTS) {
  render(
    <ListsScreen
      householdId={HOUSE}
      lists={lists}
      categories={[]}
      apply={apply}
    />,
  )
}

const linkNames = () =>
  screen.queryAllByRole('link').map((link) => link.textContent)

beforeEach(() => {
  vi.resetAllMocks()
  templates.listAll.mockResolvedValue([])
})
afterEach(cleanup)

describe('ListsScreen', () => {
  it('active lists in their order, each a link to the list', () => {
    show()
    expect(linkNames()).toEqual(['Casa›', 'Spesa›'])
    expect(
      screen.getByRole('link', { name: /Spesa/ }).getAttribute('href'),
    ).toBe(`#/spesa/${L1}`)
  })

  it('archived lists are behind a button', async () => {
    show()
    const toggle = screen.getByRole('button', { name: 'Liste archiviate (1)' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    await userEvent.click(toggle)
    expect(linkNames()).toEqual(['Casa›', 'Spesa›', 'Natale›'])
    expect(
      screen
        .getByRole('button', { name: 'Nascondi le liste archiviate' })
        .getAttribute('aria-expanded'),
    ).toBe('true')
  })

  it('without lists, says to make one', () => {
    show([])
    expect(screen.getByText(/Nessuna lista/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /archiviate/ })).toBeNull()
  })

  it('creates a list and opens it', async () => {
    const made = list({ id: NEW, name: 'Grigliata' })
    repo.create.mockResolvedValue(made)
    show()
    await userEvent.type(screen.getByLabelText('Nuova lista'), ' Grigliata ')
    await userEvent.click(screen.getByRole('button', { name: 'Crea lista' }))
    expect(repo.create).toHaveBeenCalledWith({
      householdId: HOUSE,
      name: 'Grigliata',
      position: 0,
    })
    expect(apply).toHaveBeenCalledWith({
      table: 'lists',
      kind: 'upsert',
      row: made,
    })
    expect(route.navigate).toHaveBeenCalledWith({ name: 'list', listId: NEW })
  })

  it('an empty name is refused without saving', async () => {
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Crea lista' }))
    expect(screen.getByText('Inserisci il nome della lista')).toBeTruthy()
    expect(repo.create).not.toHaveBeenCalled()
  })

  it('a failed save keeps the name typed and shows why', async () => {
    repo.create.mockRejectedValue(new DataError('network'))
    show()
    await userEvent.type(screen.getByLabelText('Nuova lista'), 'Grigliata')
    await userEvent.click(screen.getByRole('button', { name: 'Crea lista' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /Connessione assente/,
    )
    expect(
      (screen.getByLabelText('Nuova lista') as HTMLInputElement).value,
    ).toBe('Grigliata')
    expect(route.navigate).not.toHaveBeenCalled()
  })
})
