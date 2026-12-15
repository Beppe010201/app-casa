// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from '@/data/errors.ts'
import type { ListTemplate } from '@/data/types.ts'
import { NewListFromTemplate } from './NewListFromTemplate.tsx'

const repo = vi.hoisted(() => ({ listAll: vi.fn() }))
vi.mock('@/data/templatesRepo.ts', () => ({ templatesRepo: repo }))
const make = vi.hoisted(() => ({ createListFromTemplate: vi.fn() }))
vi.mock('./listFromTemplate.ts', () => make)
const route = vi.hoisted(() => ({ navigate: vi.fn() }))
vi.mock('@/app/useRoute.ts', () => route)

const HOUSE = '33333333-3333-4333-8333-333333333333'
const NEW_LIST = '44444444-4444-4444-8444-444444444444'
const T = '2026-12-09T10:00:00.000Z'

const item = (name: string) => ({
  name,
  quantity: null,
  unit: null,
  categoryId: null,
  categoryName: null,
  note: null,
  customFields: {},
})

const template = (
  id: string,
  name: string,
  content: ListTemplate['content'],
): ListTemplate => ({ id, name, description: null, content, updatedAt: T })

const WEEK = template('t-week', 'Settimana', {
  items: [item('Latte'), item('Pane')],
  fields: [],
})
const BBQ = template('t-bbq', 'Grigliata', {
  items: [item('Carbone')],
  fields: [],
})
const BROKEN = template('t-broken', 'Vecchio', null)

const apply = vi.fn()

function show() {
  render(
    <NewListFromTemplate householdId={HOUSE} categories={[]} apply={apply} />,
  )
}

beforeEach(() => vi.resetAllMocks())
afterEach(cleanup)

describe('NewListFromTemplate', () => {
  it('hidden while there is no readable template', async () => {
    repo.listAll.mockResolvedValue([BROKEN])
    show()
    await vi.waitFor(() => expect(repo.listAll).toHaveBeenCalled())
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('choose a template, keep or change the name, then the list opens', async () => {
    repo.listAll.mockResolvedValue([WEEK, BBQ, BROKEN])
    const list = { id: NEW_LIST }
    make.createListFromTemplate.mockResolvedValue(list)
    show()
    const open = await screen.findByRole('button', {
      name: 'Nuova lista da modello',
    })
    await userEvent.click(open)

    const select = screen.getByLabelText('Modello') as HTMLSelectElement
    expect([...select.options].map((o) => o.textContent)).toEqual([
      'Grigliata (1 voce)',
      'Settimana (2 voci)',
    ])
    const name = () =>
      screen.getByLabelText('Nome della nuova lista') as HTMLInputElement
    expect(name().value).toBe('Grigliata')

    await userEvent.selectOptions(select, 't-week')
    expect(name().value).toBe('Settimana')
    await userEvent.clear(name())
    await userEvent.type(name(), 'Spesa di sabato')
    await userEvent.click(
      screen.getByRole('button', { name: 'Crea lista dal modello' }),
    )

    expect(make.createListFromTemplate).toHaveBeenCalledWith({
      householdId: HOUSE,
      name: 'Spesa di sabato',
      templateId: 't-week',
      content: WEEK.content,
      categories: [],
    })
    expect(apply).toHaveBeenCalledWith({
      table: 'lists',
      kind: 'upsert',
      row: list,
    })
    expect(route.navigate).toHaveBeenCalledWith({
      name: 'list',
      listId: NEW_LIST,
    })
  })

  it('an empty name is refused', async () => {
    repo.listAll.mockResolvedValue([WEEK])
    show()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Nuova lista da modello' }),
    )
    await userEvent.clear(screen.getByLabelText('Nome della nuova lista'))
    await userEvent.click(
      screen.getByRole('button', { name: 'Crea lista dal modello' }),
    )
    expect(screen.getByText('Inserisci il nome della lista')).toBeTruthy()
    expect(make.createListFromTemplate).not.toHaveBeenCalled()
  })

  it('on failure the error is shown and nothing opens', async () => {
    repo.listAll.mockResolvedValue([WEEK])
    make.createListFromTemplate.mockRejectedValue(new DataError('network'))
    show()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Nuova lista da modello' }),
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Crea lista dal modello' }),
    )
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /Connessione assente/,
    )
    expect(route.navigate).not.toHaveBeenCalled()
  })
})
