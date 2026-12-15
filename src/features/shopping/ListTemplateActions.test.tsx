// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from '@/data/errors.ts'
import type { ShoppingChange } from '@/data/shoppingRealtime.ts'
import type {
  ListItem,
  ListTemplate,
  ShoppingCategory,
  ShoppingList,
} from '@/data/types.ts'
import { ListTemplateActions } from './ListTemplateActions.tsx'

const repo = vi.hoisted(() => ({
  listAll: vi.fn(),
  create: vi.fn(),
  replaceContent: vi.fn(),
}))
vi.mock('@/data/templatesRepo.ts', () => ({ templatesRepo: repo }))
const lists = vi.hoisted(() => ({ linkTemplate: vi.fn() }))
vi.mock('@/data/listsRepo.ts', () => ({ listsRepo: lists }))

const HOUSE = '33333333-3333-4333-8333-333333333333'
const TEMPLATE = '88888888-8888-4888-8888-888888888888'
const T = '2026-12-09T10:00:00.000Z'

const DAIRY: ShoppingCategory = {
  id: '66666666-6666-4666-8666-666666666666',
  name: 'Latticini',
  icon: '🥛',
  color: '#2563eb',
  position: 0,
  updatedAt: T,
}

const list = (templateId: string | null = null): ShoppingList => ({
  id: '44444444-4444-4444-8444-444444444444',
  name: 'Spesa settimanale',
  kind: 'shopping',
  templateId,
  archived: false,
  position: 0,
  createdAt: T,
  updatedAt: T,
})

const item = (id: string, name: string, checked: boolean): ListItem => ({
  id,
  listId: list().id,
  name,
  quantity: 2,
  unit: 'l',
  categoryId: DAIRY.id,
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

// One checked, one written twice: saved once each, without the check
const ITEMS = [
  item('i1', 'Latte', true),
  item('i2', 'Pane', false),
  item('i3', 'pane', false),
]

const SAVED_CONTENT = {
  items: [
    {
      name: 'Latte',
      quantity: 2,
      unit: 'l',
      categoryId: DAIRY.id,
      categoryName: 'Latticini',
      note: null,
      customFields: {},
    },
    {
      name: 'Pane',
      quantity: 2,
      unit: 'l',
      categoryId: DAIRY.id,
      categoryName: 'Latticini',
      note: null,
      customFields: {},
    },
  ],
  fields: [],
}

const template = (name: string, id = TEMPLATE): ListTemplate => ({
  id,
  name,
  description: null,
  content: { items: [], fields: [] },
  updatedAt: T,
})

/** Keeps the list like the real screen: a saved list replaces the old one. */
function Harness({ start, items }: { start: ShoppingList; items: ListItem[] }) {
  const [current, setCurrent] = useState(start)
  const apply = (change: ShoppingChange) => {
    if (change.table === 'lists' && change.kind === 'upsert') {
      setCurrent(change.row)
    }
  }
  return (
    <ListTemplateActions
      householdId={HOUSE}
      list={current}
      items={items}
      categories={[DAIRY]}
      apply={apply}
    />
  )
}

function show(currentList: ShoppingList, items: ListItem[] = ITEMS) {
  render(<Harness start={currentList} items={items} />)
}

const saveAs = async (description = '') => {
  await userEvent.click(
    await screen.findByRole('button', { name: 'Salva come modello' }),
  )
  const form = screen.getByRole('form', { name: 'Salva come modello' })
  if (description) {
    await userEvent.type(
      within(form).getByLabelText('Descrizione (facoltativa)'),
      description,
    )
  }
  await userEvent.click(
    within(form).getByRole('button', { name: 'Salva modello' }),
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  lists.linkTemplate.mockImplementation(async (id, templateId) => ({
    ...list(templateId),
    id,
  }))
})
afterEach(cleanup)

describe('ListTemplateActions', () => {
  it('saves the items as a new template, named like the list', async () => {
    repo.listAll.mockResolvedValue([])
    repo.create.mockImplementation(async (input) => ({
      ...template(input.name, 'new'),
      content: input.content,
    }))
    show(list())
    await userEvent.click(
      await screen.findByRole('button', { name: 'Salva come modello' }),
    )
    const form = screen.getByRole('form', { name: 'Salva come modello' })
    expect(
      (within(form).getByLabelText('Nome del modello') as HTMLInputElement)
        .value,
    ).toBe('Spesa settimanale')
    await userEvent.type(
      within(form).getByLabelText('Descrizione (facoltativa)'),
      'Il sabato',
    )
    await userEvent.click(
      within(form).getByRole('button', { name: 'Salva modello' }),
    )
    expect(repo.create).toHaveBeenCalledWith({
      householdId: HOUSE,
      name: 'Spesa settimanale',
      description: 'Il sabato',
      content: SAVED_CONTENT,
    })
    expect((await screen.findByRole('status')).textContent).toBe(
      'Modello “Spesa settimanale” salvato e collegato a questa lista.',
    )
  })

  it('links the list to the new template: "Aggiorna" is there at once', async () => {
    repo.listAll.mockResolvedValue([])
    repo.create.mockImplementation(async (input) => ({
      ...template(input.name, TEMPLATE),
      content: input.content,
    }))
    lists.linkTemplate.mockImplementation(async (id, templateId) => ({
      ...list(templateId),
      id,
    }))
    show(list())
    expect(screen.queryByRole('button', { name: /^Aggiorna/ })).toBeNull()
    await saveAs()
    expect(lists.linkTemplate).toHaveBeenCalledWith(list().id, TEMPLATE)
    expect(
      await screen.findByRole('button', {
        name: 'Aggiorna il modello “Spesa settimanale”',
      }),
    ).toBeTruthy()
  })

  it('template saved but list not linked: says so, and links on retry', async () => {
    repo.listAll.mockResolvedValue([])
    repo.create.mockImplementation(async (input) => ({
      ...template(input.name, TEMPLATE),
      content: input.content,
    }))
    lists.linkTemplate
      .mockRejectedValueOnce(new DataError('network'))
      .mockImplementationOnce(async (id, templateId) => ({
        ...list(templateId),
        id,
      }))
    show(list())
    await saveAs()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(
      'Modello “Spesa settimanale” salvato, ma questa lista non è stata collegata',
    )
    expect(alert.textContent).toMatch(/Connessione assente/)
    expect(screen.queryByRole('button', { name: /^Aggiorna/ })).toBeNull()

    await userEvent.click(
      screen.getByRole('button', { name: 'Collega di nuovo' }),
    )
    expect(lists.linkTemplate).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(
      await screen.findByRole('button', { name: /^Aggiorna il modello/ }),
    ).toBeTruthy()
  })

  it('refuses the name of another template without saving', async () => {
    repo.listAll.mockResolvedValue([template('SPESA settimanale')])
    show(list())
    await userEvent.click(
      await screen.findByRole('button', { name: 'Salva come modello' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Salva modello' }))
    expect(
      screen.getByText('Esiste già un modello con questo nome'),
    ).toBeTruthy()
    expect(repo.create).not.toHaveBeenCalled()
  })

  it('an empty list cannot become a template', async () => {
    repo.listAll.mockResolvedValue([])
    show(list(), [])
    const button = await screen.findByRole('button', {
      name: 'Salva come modello',
    })
    expect((button as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/La lista è vuota/)).toBeTruthy()
  })

  it('no "Aggiorna" for a list not made from a template', async () => {
    repo.listAll.mockResolvedValue([template('Settimana')])
    show(list())
    await screen.findByRole('button', { name: 'Salva come modello' })
    expect(screen.queryByRole('button', { name: /^Aggiorna/ })).toBeNull()
  })

  it('no "Aggiorna" when its template was deleted', async () => {
    repo.listAll.mockResolvedValue([])
    show(list(TEMPLATE))
    await screen.findByRole('button', { name: 'Salva come modello' })
    expect(screen.queryByRole('button', { name: /^Aggiorna/ })).toBeNull()
  })

  it('"Aggiorna" names the template, asks, then overwrites it', async () => {
    repo.listAll.mockResolvedValue([template('Settimana')])
    repo.replaceContent.mockImplementation(async (id, content) => ({
      ...template('Settimana', id),
      content,
    }))
    show(list(TEMPLATE))
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Aggiorna il modello “Settimana”',
      }),
    )
    const confirm = screen.getByRole('group', {
      name: 'Conferma aggiornamento del modello',
    })
    expect(confirm.textContent).toContain(
      'Sovrascrivere il modello “Settimana” con le voci attuali di questa lista (2 voci, senza spunte)?',
    )
    expect(repo.replaceContent).not.toHaveBeenCalled()
    await userEvent.click(
      within(confirm).getByRole('button', { name: 'Sì, sovrascrivi' }),
    )
    expect(repo.replaceContent).toHaveBeenCalledWith(TEMPLATE, SAVED_CONTENT)
    expect((await screen.findByRole('status')).textContent).toBe(
      'Modello “Settimana” aggiornato.',
    )
  })

  it('"No" leaves the template as it was', async () => {
    repo.listAll.mockResolvedValue([template('Settimana')])
    show(list(TEMPLATE))
    await userEvent.click(
      await screen.findByRole('button', { name: /^Aggiorna/ }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'No' }))
    expect(screen.queryByRole('group')).toBeNull()
    expect(repo.replaceContent).not.toHaveBeenCalled()
  })
})
