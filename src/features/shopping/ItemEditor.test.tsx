// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from '@/data/errors.ts'
import type { ListItem } from '@/data/types.ts'
import { ItemEditor } from './ItemEditor.tsx'
import { BREAD, DAIRY, DAIRY_ID, item } from './testing/fixtures.ts'

const repo = vi.hoisted(() => ({ update: vi.fn(), remove: vi.fn() }))
vi.mock('@/data/listItemsRepo.ts', () => ({ listItemsRepo: repo }))

const MILK = item('i1', 'Latte', {
  quantity: 1.5,
  unit: 'l',
  categoryId: DAIRY_ID,
  note: 'Intero',
})

const apply = vi.fn()
const onClose = vi.fn()

function show(start: ListItem = MILK) {
  render(
    <ItemEditor
      item={start}
      categories={[BREAD, DAIRY]}
      apply={apply}
      onClose={onClose}
    />,
  )
}

const field = (label: string) =>
  screen.getByLabelText(label) as HTMLInputElement

beforeEach(() => vi.resetAllMocks())
afterEach(cleanup)

describe('ItemEditor', () => {
  it('starts with the values of the item, quantity with the comma', () => {
    show()
    expect(field('Nome').value).toBe('Latte')
    expect(field('Quantità').value).toBe('1,5')
    expect(field('Unità').value).toBe('l')
    expect(field('Categoria').value).toBe(DAIRY_ID)
    expect(field('Nota').value).toBe('Intero')
  })

  it('saves the changes and closes', async () => {
    const saved = { ...MILK, name: 'Latte di soia', quantity: 2 }
    repo.update.mockResolvedValue(saved)
    show()
    await userEvent.clear(field('Nome'))
    await userEvent.type(field('Nome'), '  Latte di soia ')
    await userEvent.clear(field('Quantità'))
    await userEvent.type(field('Quantità'), '2')
    await userEvent.selectOptions(field('Categoria'), '')
    await userEvent.clear(field('Nota'))
    await userEvent.click(screen.getByRole('button', { name: 'Salva' }))
    expect(repo.update).toHaveBeenCalledWith('i1', {
      name: 'Latte di soia',
      quantity: 2,
      unit: 'l',
      categoryId: null,
      note: null,
    })
    expect(apply).toHaveBeenCalledWith({
      table: 'items',
      kind: 'upsert',
      row: saved,
    })
    expect(onClose).toHaveBeenCalled()
  })

  it('shows the field errors and saves nothing', async () => {
    show()
    await userEvent.clear(field('Nome'))
    await userEvent.clear(field('Quantità'))
    await userEvent.type(field('Quantità'), 'due')
    await userEvent.click(screen.getByRole('button', { name: 'Salva' }))
    expect(screen.getByText('Scrivi cosa aggiungere')).toBeTruthy()
    expect(
      screen.getByText('Scrivi un numero, per esempio 2 o 1,5'),
    ).toBeTruthy()
    expect(field('Quantità').getAttribute('aria-invalid')).toBe('true')
    expect(repo.update).not.toHaveBeenCalled()
  })

  it('a category deleted meanwhile shows as "Senza categoria"', () => {
    show(item('i2', 'Burro', { categoryId: 'gone' }))
    expect(field('Categoria').value).toBe('')
  })

  it('deletes the item', async () => {
    repo.remove.mockResolvedValue(undefined)
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Elimina voce' }))
    expect(repo.remove).toHaveBeenCalledWith('i1')
    expect(apply).toHaveBeenCalledWith({
      table: 'items',
      kind: 'delete',
      id: 'i1',
    })
    expect(onClose).toHaveBeenCalled()
  })

  it('an error keeps the editor open with the message', async () => {
    repo.update.mockRejectedValue(new DataError('not_found'))
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Salva' }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Elemento non trovato: forse è già stato modificato.',
    )
    expect(onClose).not.toHaveBeenCalled()
    expect(
      (screen.getByRole('button', { name: 'Salva' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false)
  })
})
