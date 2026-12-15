// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ListItem, Product, ShoppingCategory } from '@/data/types.ts'
import { AddItemForm } from './AddItemForm.tsx'
import { fakeActions, list } from './testing/fixtures.ts'

const T = '2026-12-08T10:00:00.000Z'
const LIST = '44444444-4444-4444-8444-444444444444'
const SHOPPING = list({ id: LIST })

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
  customFields: {},
  createdAt: T,
  updatedAt: T,
})

let actions = fakeActions()

function renderForm(items: ListItem[] = []) {
  render(
    <AddItemForm
      list={SHOPPING}
      items={items}
      products={PRODUCTS}
      categories={[DAIRY]}
      actions={actions}
    />,
  )
  return {
    input: screen.getByRole('combobox', { name: 'Aggiungi alla lista' }),
  }
}

const options = () =>
  screen.queryAllByRole('option').map((option) => option.textContent)

beforeEach(() => {
  actions = fakeActions()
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
    const { input } = renderForm()
    await userEvent.type(input, 'lat')
    await userEvent.keyboard('{ArrowDown}')
    const first = screen.getAllByRole('option')[0]!
    expect(first.getAttribute('aria-selected')).toBe('true')
    expect(input.getAttribute('aria-activedescendant')).toBe(first.id)
    await userEvent.keyboard('{Enter}')
    expect(actions.addItem).toHaveBeenCalledOnce()
    expect(actions.addItem).toHaveBeenCalledWith(SHOPPING, {
      name: 'Latte intero',
      quantity: 2,
      unit: 'l',
      categoryId: 'dairy',
      note: null,
    })
    expect((input as HTMLInputElement).value).toBe('')
    expect(document.activeElement).toBe(input)
  })

  it('a tap on a suggestion adds it', async () => {
    const { input } = renderForm()
    await userEvent.type(input, 'pa')
    await userEvent.click(screen.getByRole('option', { name: /Pane/ }))
    expect(actions.addItem).toHaveBeenCalledWith(
      SHOPPING,
      expect.objectContaining({ name: 'Pane' }),
    )
  })

  it('Enter without choosing adds the typed text; a known name gets its usual values', async () => {
    const { input } = renderForm()
    await userEvent.type(input, 'latte INTERO{Enter}')
    expect(actions.addItem).toHaveBeenLastCalledWith(
      SHOPPING,
      expect.objectContaining({
        name: 'Latte intero',
        quantity: 2,
        categoryId: 'dairy',
      }),
    )
    await userEvent.type(input, 'Sale grosso{Enter}')
    expect(actions.addItem).toHaveBeenLastCalledWith(
      SHOPPING,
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
    expect(actions.addItem).not.toHaveBeenCalled()
  })
})
