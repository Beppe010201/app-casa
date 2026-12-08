// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ListItem, Product, ShoppingCategory } from '@/data/types.ts'
import { AddItemForm } from './AddItemForm.tsx'

const repo = vi.hoisted(() => ({ add: vi.fn() }))
vi.mock('@/data/listItemsRepo.ts', () => ({ listItemsRepo: repo }))

const T = '2026-12-08T10:00:00.000Z'
const HOUSE = '33333333-3333-4333-8333-333333333333'
const LIST = '44444444-4444-4444-8444-444444444444'

const DAIRY: ShoppingCategory = {
  id: 'dairy',
  name: 'Latticini',
  icon: '🥛',
  color: '#2563eb',
  position: 0,
  updatedAt: T,
}

const product = (
  name: string,
  useCount: number,
  over: Partial<Product> = {},
): Product => ({
  id: name,
  name,
  categoryId: null,
  defaultQuantity: null,
  defaultUnit: null,
  useCount,
  lastUsedAt: T,
  updatedAt: T,
  ...over,
})

const PRODUCTS = [
  product('Latte intero', 9, {
    categoryId: 'dairy',
    defaultQuantity: 2,
    defaultUnit: 'l',
  }),
  product('Lattuga', 3),
  product('Pane', 5),
]

const item = (name: string, checked = false): ListItem => ({
  id: name,
  listId: LIST,
  name,
  quantity: null,
  unit: null,
  categoryId: null,
  productId: null,
  note: null,
  checked,
  checkedBy: null,
  checkedAt: checked ? T : null,
  position: 0,
  createdAt: T,
  updatedAt: T,
})

function renderForm(items: ListItem[] = []) {
  const apply = vi.fn()
  render(
    <AddItemForm
      householdId={HOUSE}
      listId={LIST}
      items={items}
      products={PRODUCTS}
      categories={[DAIRY]}
      apply={apply}
    />,
  )
  return {
    apply,
    input: screen.getByRole('combobox', { name: 'Aggiungi alla lista' }),
  }
}

const options = () =>
  screen.queryAllByRole('option').map((option) => option.textContent)

beforeEach(() => {
  vi.resetAllMocks()
  repo.add.mockImplementation(async (draft) => ({
    ...item(draft.name),
    ...draft,
  }))
})
afterEach(cleanup)

describe('AddItemForm: suggestions', () => {
  it('typing shows the matching products, most used first, with usual amount and category', async () => {
    const { input } = renderForm()
    expect(input.getAttribute('aria-expanded')).toBe('false')
    await userEvent.type(input, 'lat')
    expect(input.getAttribute('aria-expanded')).toBe('true')
    expect(options()).toEqual(['🥛Latte intero · 2 lLatticini', 'Lattuga'])
  })

  it('does not suggest what is already in the list to buy', async () => {
    const { input } = renderForm([item('Latte intero'), item('Lattuga', true)])
    await userEvent.type(input, 'lat')
    expect(options()).toEqual(['Lattuga'])
  })

  it('↓ and Enter add the chosen product with its usual values', async () => {
    const { input, apply } = renderForm()
    await userEvent.type(input, 'lat')
    await userEvent.keyboard('{ArrowDown}')
    const first = screen.getAllByRole('option')[0]!
    expect(first.getAttribute('aria-selected')).toBe('true')
    expect(input.getAttribute('aria-activedescendant')).toBe(first.id)
    await userEvent.keyboard('{Enter}')
    expect(repo.add).toHaveBeenCalledWith({
      householdId: HOUSE,
      listId: LIST,
      name: 'Latte intero',
      quantity: 2,
      unit: 'l',
      categoryId: 'dairy',
      note: null,
    })
    expect(apply).toHaveBeenCalledOnce()
    expect((input as HTMLInputElement).value).toBe('')
    expect(document.activeElement).toBe(input)
  })

  it('a tap on a suggestion adds it', async () => {
    const { input } = renderForm()
    await userEvent.type(input, 'pa')
    await userEvent.click(screen.getByRole('option', { name: /Pane/ }))
    expect(repo.add).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Pane' }),
    )
  })

  it('Enter without choosing adds the typed text; a known name gets its usual values', async () => {
    const { input } = renderForm()
    await userEvent.type(input, 'latte INTERO{Enter}')
    expect(repo.add).toHaveBeenLastCalledWith(
      expect.objectContaining({
        name: 'Latte intero',
        quantity: 2,
        categoryId: 'dairy',
      }),
    )
    await userEvent.type(input, 'Sale grosso{Enter}')
    expect(repo.add).toHaveBeenLastCalledWith(
      expect.objectContaining({
        name: 'Sale grosso',
        quantity: null,
        categoryId: null,
      }),
    )
  })

  it('Esc closes the suggestions; an empty name is refused', async () => {
    const { input } = renderForm()
    await userEvent.type(input, 'lat')
    await userEvent.keyboard('{Escape}')
    expect(options()).toEqual([])
    await userEvent.clear(input)
    await userEvent.keyboard('{Enter}')
    expect(screen.getByText('Scrivi cosa aggiungere')).toBeTruthy()
    expect(repo.add).not.toHaveBeenCalled()
  })
})
