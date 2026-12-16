// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ListTemplate, ShoppingCategory } from '@/data/types.ts'
import { TemplatesScreen } from './TemplatesScreen.tsx'

const repo = vi.hoisted(() => ({
  listAll: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}))
const eventRepo = vi.hoisted(() => ({
  listAll: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}))
const calendarRepo = vi.hoisted(() => ({
  listAll: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}))
vi.mock('@/data/templatesRepo.ts', () => ({
  templatesRepo: repo,
  eventTemplatesRepo: eventRepo,
  calendarTemplatesRepo: calendarRepo,
}))
const make = vi.hoisted(() => ({ createListFromTemplate: vi.fn() }))
vi.mock('./listFromTemplate.ts', () => make)
const route = vi.hoisted(() => ({ navigate: vi.fn() }))
vi.mock('@/app/useRoute.ts', () => route)

const HOUSE = '33333333-3333-4333-8333-333333333333'
const T = '2026-12-09T10:00:00.000Z'
const NEW_LIST = '44444444-4444-4444-8444-444444444444'

const DAIRY: ShoppingCategory = {
  id: '66666666-6666-4666-8666-666666666666',
  name: 'Latticini',
  icon: '🥛',
  color: '#2563eb',
  position: 0,
  updatedAt: T,
}

const WEEK: ListTemplate = {
  id: 't-week',
  name: 'Settimana',
  description: 'Il sabato',
  content: {
    items: [
      {
        name: 'Latte',
        quantity: 2,
        unit: 'l',
        categoryId: DAIRY.id,
        categoryName: 'Latticini',
        note: 'Senza lattosio',
        customFields: {},
      },
      {
        name: 'Pane',
        quantity: null,
        unit: null,
        categoryId: null,
        categoryName: null,
        note: null,
        customFields: {},
      },
    ],
    fields: [],
  },
  updatedAt: T,
}

const BBQ: ListTemplate = {
  id: 't-bbq',
  name: 'Grigliata',
  description: null,
  content: { items: [], fields: [] },
  updatedAt: T,
}

const BROKEN: ListTemplate = {
  id: 't-broken',
  name: 'Vecchio',
  description: null,
  content: null,
  updatedAt: T,
}

function show() {
  render(
    <TemplatesScreen
      householdId={HOUSE}
      categories={[DAIRY]}
      apply={vi.fn()}
    />,
  )
}

const card = (name: string) => screen.getByRole('article', { name })
const cardNames = () =>
  screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))

beforeEach(() => {
  vi.resetAllMocks()
  eventRepo.listAll.mockResolvedValue([])
  calendarRepo.listAll.mockResolvedValue([])
})
afterEach(cleanup)

describe('TemplatesScreen', () => {
  it('without templates, says how to make one', async () => {
    repo.listAll.mockResolvedValue([])
    show()
    expect(await screen.findByText(/apri una lista/)).toBeTruthy()
  })

  it('list templates by name, with description and item count', async () => {
    repo.listAll.mockResolvedValue([WEEK, BBQ])
    show()
    await screen.findByRole('article', { name: 'Settimana' })
    expect(
      screen.getByRole('heading', { name: 'Liste', level: 3 }),
    ).toBeTruthy()
    expect(cardNames()).toEqual(['Grigliata', 'Settimana'])
    expect(card('Settimana').textContent).toContain('Il sabato')
    expect(card('Settimana').textContent).toContain('2 voci')
  })

  it('shows the items read-only', async () => {
    repo.listAll.mockResolvedValue([WEEK])
    show()
    const toggle = await screen.findByRole('button', { name: 'Mostra le voci' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    await userEvent.click(toggle)
    const items = screen.getByRole('list', { name: 'Voci di Settimana' })
    const rows = within(items)
      .getAllByRole('listitem')
      .map((li) => li.textContent)
    expect(rows).toEqual(['🥛Latte · 2 l · LatticiniSenza lattosio', 'Pane'])
    expect(within(items).queryByRole('checkbox')).toBeNull()
    expect(within(items).queryByRole('textbox')).toBeNull()
  })

  it('renames, refusing the name of another template', async () => {
    repo.listAll.mockResolvedValue([WEEK, BBQ])
    repo.update.mockImplementation(async (id, changes) => ({
      ...WEEK,
      id,
      ...changes,
    }))
    show()
    await screen.findByRole('article', { name: 'Settimana' })
    await userEvent.click(
      within(card('Settimana')).getByRole('button', { name: 'Modifica' }),
    )
    const form = screen.getByRole('form', { name: 'Modifica Settimana' })
    const name = within(form).getByLabelText('Nome del modello')
    await userEvent.clear(name)
    await userEvent.type(name, 'grigliata')
    await userEvent.click(within(form).getByRole('button', { name: 'Salva' }))
    expect(
      within(form).getByText('Esiste già un modello con questo nome'),
    ).toBeTruthy()
    expect(repo.update).not.toHaveBeenCalled()

    await userEvent.clear(name)
    await userEvent.type(name, 'Spesa del sabato')
    await userEvent.clear(within(form).getByLabelText(/Descrizione/))
    await userEvent.click(within(form).getByRole('button', { name: 'Salva' }))
    expect(repo.update).toHaveBeenCalledWith('t-week', {
      name: 'Spesa del sabato',
      description: null,
    })
    expect(cardNames()).toEqual(['Grigliata', 'Spesa del sabato'])
  })

  it('deletes after asking; lists made from it are said to stay', async () => {
    repo.listAll.mockResolvedValue([WEEK, BBQ])
    repo.remove.mockResolvedValue(undefined)
    show()
    await screen.findByRole('article', { name: 'Settimana' })
    await userEvent.click(
      within(card('Settimana')).getByRole('button', { name: 'Elimina' }),
    )
    const confirm = screen.getByRole('group', {
      name: 'Conferma eliminazione',
    })
    expect(confirm.textContent).toContain(
      'Le liste create da questo modello restano',
    )
    expect(repo.remove).not.toHaveBeenCalled()
    await userEvent.click(
      within(confirm).getByRole('button', { name: 'Sì, elimina' }),
    )
    expect(repo.remove).toHaveBeenCalledWith('t-week')
    expect(cardNames()).toEqual(['Grigliata'])
  })

  it('an unreadable template can only be deleted', async () => {
    repo.listAll.mockResolvedValue([BROKEN])
    show()
    const broken = await screen.findByRole('article', { name: 'Vecchio' })
    expect(within(broken).getByRole('alert').textContent).toContain(
      'Modello non leggibile',
    )
    expect(
      within(broken)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Elimina'])
  })

  it('"Nuova lista" makes a list from the template and opens it', async () => {
    repo.listAll.mockResolvedValue([WEEK])
    make.createListFromTemplate.mockResolvedValue({ id: NEW_LIST })
    show()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Nuova lista' }),
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Crea lista dal modello' }),
    )
    expect(make.createListFromTemplate).toHaveBeenCalledWith({
      householdId: HOUSE,
      name: 'Settimana',
      templateId: 't-week',
      content: WEEK.content,
      categories: [DAIRY],
    })
    expect(route.navigate).toHaveBeenCalledWith({
      name: 'list',
      listId: NEW_LIST,
    })
  })

  it('a failed read can be tried again', async () => {
    repo.listAll
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce([BBQ])
    show()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Riprova' }),
    )
    expect(
      await screen.findByRole('article', { name: 'Grigliata' }),
    ).toBeTruthy()
  })

  it('groups events and projects, and calendars, with their content', async () => {
    repo.listAll.mockResolvedValue([])
    eventRepo.listAll.mockResolvedValue([
      {
        id: 't-move',
        name: 'Trasloco',
        description: null,
        content: {
          event: {
            title: 'Trasloco',
            description: null,
            color: null,
            calendarId: null,
            calendarName: 'Casa',
            allDay: true,
            days: 3,
            startTime: null,
            minutes: null,
            rrule: null,
            isProject: true,
          },
          customFields: {},
          sections: [
            {
              title: 'Da comprare',
              type: 'list',
              body: null,
              items: [{ text: 'Scatoloni', quantity: 20, unit: null }],
            },
          ],
        },
        updatedAt: T,
      },
    ])
    calendarRepo.listAll.mockResolvedValue([
      {
        id: 't-fix',
        name: 'Manutenzioni',
        description: null,
        content: {
          calendar: { icon: '🔧', color: '#2563eb', trackDone: true },
          fields: [
            {
              key: 'costo',
              label: 'Costo',
              type: 'number',
              required: false,
              options: { unit: '€' },
            },
          ],
        },
        updatedAt: T,
      },
    ])
    show()
    const move = await screen.findByRole('article', { name: 'Trasloco' })
    expect(
      screen.getByRole('heading', { name: 'Eventi e progetti', level: 3 }),
    ).toBeTruthy()
    expect(within(move).getByText('Progetto · Casa · 1 sezione')).toBeTruthy()
    await userEvent.click(
      within(move).getByRole('button', { name: 'Mostra il contenuto' }),
    )
    expect(within(move).getByText('Da comprare')).toBeTruthy()
    expect(within(move).getByText(/Scatoloni/)).toBeTruthy()

    const fix = await screen.findByRole('article', { name: 'Manutenzioni' })
    expect(
      within(fix).getByText('🔧 · eventi da spuntare · 1 campo'),
    ).toBeTruthy()
  })

  it('deletes an event template after asking', async () => {
    repo.listAll.mockResolvedValue([])
    eventRepo.listAll.mockResolvedValue([
      {
        id: 't-old',
        name: 'Vecchio',
        description: null,
        content: null,
        updatedAt: T,
      },
    ])
    eventRepo.remove.mockResolvedValue(undefined)
    show()
    const old = await screen.findByRole('article', { name: 'Vecchio' })
    expect(within(old).queryByRole('button', { name: 'Modifica' })).toBeNull()
    await userEvent.click(within(old).getByRole('button', { name: 'Elimina' }))
    expect(
      screen.getByText(
        /Gli eventi e i progetti creati da questo modello restano/,
      ),
    ).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Sì, elimina' }))
    expect(eventRepo.remove).toHaveBeenCalledWith('t-old')
    expect(screen.queryByRole('article', { name: 'Vecchio' })).toBeNull()
  })
})
