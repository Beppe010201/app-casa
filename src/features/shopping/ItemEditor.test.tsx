// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from '@/data/errors.ts'
import type { FieldDefinition, ListItem } from '@/data/types.ts'
import { field as calendarField } from '@/features/calendar/testing/fixtures.ts'
import { ItemEditor } from './ItemEditor.tsx'
import {
  BREAD,
  DAIRY,
  DAIRY_ID,
  fakeActions,
  item,
} from './testing/fixtures.ts'

const MILK = item('i1', 'Latte', {
  quantity: 1.5,
  unit: 'l',
  categoryId: DAIRY_ID,
  note: 'Intero',
})

let actions = fakeActions()
const onClose = vi.fn()

function show(start: ListItem = MILK, fields: FieldDefinition[] = []) {
  render(
    <ItemEditor
      item={start}
      categories={[BREAD, DAIRY]}
      fields={fields}
      actions={actions}
      onClose={onClose}
    />,
  )
}

const field = (label: string) =>
  screen.getByLabelText(label) as HTMLInputElement

beforeEach(() => {
  vi.resetAllMocks()
  actions = fakeActions()
})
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
    show()
    await userEvent.clear(field('Nome'))
    await userEvent.type(field('Nome'), '  Latte di soia ')
    await userEvent.clear(field('Quantità'))
    await userEvent.type(field('Quantità'), '2')
    await userEvent.selectOptions(field('Categoria'), '')
    await userEvent.clear(field('Nota'))
    await userEvent.click(screen.getByRole('button', { name: 'Salva' }))
    // The queue sends only what changed (shoppingActions)
    expect(actions.updateItem).toHaveBeenCalledWith(MILK, {
      name: 'Latte di soia',
      quantity: 2,
      unit: 'l',
      categoryId: null,
      note: null,
      customFields: {},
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
    expect(actions.updateItem).not.toHaveBeenCalled()
  })

  it('a category deleted meanwhile shows as "Senza categoria"', () => {
    show(item('i2', 'Burro', { categoryId: 'gone' }))
    expect(field('Categoria').value).toBe('')
  })

  it('deletes the item', async () => {
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Elimina voce' }))
    expect(actions.removeItem).toHaveBeenCalledWith(MILK)
    expect(onClose).toHaveBeenCalled()
  })

  it('an error of the device storage keeps the editor open with the message', async () => {
    actions.updateItem.mockRejectedValue(new DataError('unknown'))
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Salva' }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Qualcosa è andato storto: riprova.',
    )
    expect(onClose).not.toHaveBeenCalled()
    expect(
      (screen.getByRole('button', { name: 'Salva' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false)
  })

  describe('custom fields of the list', () => {
    const BRAND = calendarField({
      calendarId: null,
      listId: MILK.listId,
      key: 'marca',
      label: 'Marca',
      type: 'text',
      options: {},
      required: true,
    })
    const ORGANIC = calendarField({
      id: '7d7d7d7d-7d7d-4d7d-8d7d-7d7d7d7d7d7d',
      calendarId: null,
      listId: MILK.listId,
      key: 'bio',
      label: 'Bio',
      type: 'boolean',
      options: {},
      position: 1,
    })

    it('shows the saved values and saves the new ones with the item', async () => {
      show({ ...MILK, customFields: { marca: 'Granarolo', vecchio: 1 } }, [
        BRAND,
        ORGANIC,
      ])
      expect(field('Marca (obbligatorio)').value).toBe('Granarolo')
      await userEvent.click(screen.getByLabelText('Bio'))
      await userEvent.click(screen.getByRole('button', { name: 'Salva' }))
      // The unknown key of a field deleted meanwhile goes away
      expect(actions.updateItem).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          customFields: { marca: 'Granarolo', bio: true },
        }),
      )
    })

    it('a required field left empty stops the save', async () => {
      show(MILK, [BRAND])
      await userEvent.click(screen.getByRole('button', { name: 'Salva' }))
      expect(screen.getByRole('alert').textContent).toBe('Campo obbligatorio')
      expect(actions.updateItem).not.toHaveBeenCalled()
    })
  })
})
