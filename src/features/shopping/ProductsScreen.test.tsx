// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShoppingChange } from '@/data/shoppingRealtime.ts'
import type { Product, ShoppingCategory } from '@/data/types.ts'
import { applyRowChange } from '@/lib/shopping/sync.ts'
import { ProductsScreen } from './ProductsScreen.tsx'

const repo = vi.hoisted(() => ({ update: vi.fn(), remove: vi.fn() }))
vi.mock('@/data/productsRepo.ts', () => ({ productsRepo: repo }))

const T = '2026-12-08T10:00:00.000Z'
const DAIRY_ID = '66666666-6666-4666-8666-666666666666'
const DAIRY: ShoppingCategory = {
  id: DAIRY_ID,
  name: 'Latticini',
  icon: '🥛',
  color: '#2563eb',
  position: 0,
  updatedAt: T,
}

const product = (id: string, name: string, useCount: number): Product => ({
  id,
  name,
  categoryId: null,
  defaultQuantity: null,
  defaultUnit: null,
  useCount,
  lastUsedAt: T,
  updatedAt: T,
})

const START = [
  product('p1', 'Pane', 1),
  product('p2', 'Lattte', 2),
  product('p3', 'Latte', 7),
]

function Harness() {
  const [rows, setRows] = useState(START)
  const apply = (change: ShoppingChange) => {
    if (change.table === 'products') {
      setRows((current) => applyRowChange(current, change))
    }
  }
  return <ProductsScreen products={rows} categories={[DAIRY]} apply={apply} />
}

const names = () =>
  screen
    .queryAllByRole('button', { name: /^Modifica / })
    .map((b) => b.getAttribute('aria-label')!.replace('Modifica ', ''))

beforeEach(() => vi.resetAllMocks())
afterEach(cleanup)

describe('ProductsScreen', () => {
  it('most used first, with how many times', () => {
    render(<Harness />)
    expect(names()).toEqual(['Latte', 'Lattte', 'Pane'])
    expect(screen.getByText('usato 7 volte')).toBeTruthy()
    expect(screen.getByText('usato 1 volta')).toBeTruthy()
  })

  it('search ignores case and accents', async () => {
    render(<Harness />)
    await userEvent.type(screen.getByLabelText('Cerca'), 'PÀN')
    expect(names()).toEqual(['Pane'])
  })

  it('"Dimentica" removes a wrong product (a typo) and announces it', async () => {
    repo.remove.mockResolvedValue(undefined)
    render(<Harness />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Dimentica Lattte' }),
    )
    expect(repo.remove).toHaveBeenCalledWith('p2')
    expect(names()).toEqual(['Latte', 'Pane'])
    expect(screen.getByRole('status').textContent).toBe(
      'Lattte dimenticato: non verrà più suggerito',
    )
  })

  it('changes name, usual amount and category', async () => {
    repo.update.mockImplementation(async (id, changes) => ({
      ...START.find((p) => p.id === id)!,
      ...changes,
      updatedAt: '2026-12-08T10:00:01.000Z',
    }))
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Modifica Pane' }))
    const form = screen.getByRole('form', { name: 'Modifica Pane' })
    const name = within(form).getByLabelText('Nome')
    await userEvent.clear(name)
    await userEvent.type(name, 'Pane integrale')
    await userEvent.type(
      within(form).getByLabelText('Quantità abituale'),
      '0,5',
    )
    await userEvent.type(within(form).getByLabelText('Unità'), 'kg')
    await userEvent.selectOptions(
      within(form).getByLabelText('Categoria abituale'),
      DAIRY_ID,
    )
    await userEvent.click(within(form).getByRole('button', { name: 'Salva' }))
    expect(repo.update).toHaveBeenCalledWith('p1', {
      name: 'Pane integrale',
      categoryId: DAIRY_ID,
      defaultQuantity: 0.5,
      defaultUnit: 'kg',
    })
    expect(names()).toContain('Pane integrale')
  })

  it('refuses the name of another product without saving', async () => {
    render(<Harness />)
    await userEvent.click(
      screen.getByRole('button', { name: 'Modifica Lattte' }),
    )
    const form = screen.getByRole('form', { name: 'Modifica Lattte' })
    const name = within(form).getByLabelText('Nome')
    await userEvent.clear(name)
    await userEvent.type(name, 'latte')
    await userEvent.click(within(form).getByRole('button', { name: 'Salva' }))
    expect(
      within(form).getByText('Esiste già un prodotto con questo nome'),
    ).toBeTruthy()
    expect(repo.update).not.toHaveBeenCalled()
  })
})
