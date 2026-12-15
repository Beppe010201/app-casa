// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Member, SectionItem } from '@/data/types.ts'
import { EventPage } from '@/features/calendar/EventPage.tsx'
import { projectRoutes } from '@/features/calendar/eventRoutes.ts'
import {
  calendar,
  project,
  PROJECT_ID,
  section,
  SECTION_ID,
  sectionItem,
  weeklyEvent,
} from '@/features/calendar/testing/fixtures.ts'
import type { CalendarRows } from '@/features/calendar/occurrences.ts'

const nav = vi.hoisted(() => ({ navigate: vi.fn() }))
vi.mock('@/app/useRoute.ts', () => nav)

const repo = vi.hoisted(() => ({
  createSection: vi.fn(),
  updateSection: vi.fn(),
  removeSection: vi.fn(),
  createItem: vi.fn(),
  updateItem: vi.fn(),
  removeItem: vi.fn(),
  setPositions: vi.fn(),
}))
vi.mock('@/data/projectSectionsRepo.ts', () => ({
  projectSectionsRepo: repo,
}))

const actions = vi.hoisted(() => ({
  deleteEvent: vi.fn(),
  setProject: vi.fn(),
}))
vi.mock('@/features/calendar/eventActions.ts', async (original) => ({
  ...(await original<typeof import('@/features/calendar/eventActions.ts')>()),
  ...actions,
}))

const HOUSE = '33333333-3333-4333-8333-333333333333'
const ITEM_A = '90909090-9090-4090-8090-909090909090'
const ITEM_B = '91919191-9191-4191-8191-919191919191'
const members: Member[] = [
  { userId: 'u1', role: 'owner', displayName: 'Prova Uno' },
]

const single = weeklyEvent({
  id: '92929292-9292-4292-8292-929292929292',
  title: 'Idraulico',
  rrule: null,
})

const rows: CalendarRows = {
  calendars: [calendar()],
  events: [project(), single],
  exceptions: [],
  statuses: [],
}

const apply = vi.fn()
const onCheckItem = vi.fn()

function open(
  eventId: string,
  sections = [section()],
  items: SectionItem[] = [
    sectionItem(ITEM_A, 'Cambio di residenza', { checked: true }),
    sectionItem(ITEM_B, 'Prenotare la ditta', { position: 1 }),
  ],
) {
  render(
    <EventPage
      householdId={HOUSE}
      eventId={eventId}
      occurrenceKey={null}
      rows={rows}
      members={members}
      apply={apply}
      onToggleDone={vi.fn()}
      sections={sections}
      sectionItems={items}
      onCheckItem={onCheckItem}
      routes={projectRoutes()}
    />,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
})
afterEach(cleanup)

describe('project page', () => {
  it('shows the sections with the progress; checking goes through the queue', async () => {
    open(PROJECT_ID)
    expect(screen.getByText('1 di 2 fatte')).toBeTruthy()
    const todo = screen.getByRole('region', { name: 'Da fare' })
    await userEvent.click(within(todo).getByLabelText('Prenotare la ditta'))
    expect(onCheckItem).toHaveBeenCalledWith(
      expect.objectContaining({ id: ITEM_B }),
      true,
    )
  })

  it('adds a section at the end', async () => {
    const saved = section({
      id: '93939393-9393-4393-8393-939393939393',
      title: 'Da comprare',
      type: 'list',
      position: 1,
    })
    repo.createSection.mockResolvedValue(saved)
    open(PROJECT_ID)
    await userEvent.click(
      screen.getByRole('button', { name: 'Aggiungi sezione' }),
    )
    const form = screen.getByRole('form', { name: 'Nuova sezione' })
    await userEvent.type(within(form).getByLabelText('Titolo'), 'Da comprare')
    await userEvent.selectOptions(within(form).getByLabelText('Tipo'), 'list')
    await userEvent.click(
      within(form).getByRole('button', { name: 'Aggiungi sezione' }),
    )
    expect(repo.createSection).toHaveBeenCalledWith({
      householdId: HOUSE,
      eventId: PROJECT_ID,
      title: 'Da comprare',
      type: 'list',
      body: null,
      position: 1,
    })
    expect(apply).toHaveBeenCalledWith({
      table: 'sections',
      kind: 'upsert',
      row: saved,
    })
  })

  it('adds an item with quantity to a list section', async () => {
    const list = section({ type: 'list', title: 'Da comprare' })
    repo.createItem.mockResolvedValue(sectionItem(ITEM_A, 'Scatoloni'))
    open(PROJECT_ID, [list], [])
    await userEvent.click(screen.getByRole('button', { name: 'Aggiungi voce' }))
    await userEvent.type(screen.getByLabelText('Voce'), 'Scatoloni')
    await userEvent.type(screen.getByLabelText('Quantità'), '20')
    await userEvent.click(screen.getByRole('button', { name: 'Aggiungi' }))
    expect(repo.createItem).toHaveBeenCalledWith({
      householdId: HOUSE,
      sectionId: SECTION_ID,
      text: 'Scatoloni',
      quantity: 20,
      unit: null,
      position: 0,
    })
  })

  it('deleting a section asks first and takes its items with it', async () => {
    repo.removeSection.mockResolvedValue(undefined)
    open(PROJECT_ID)
    await userEvent.click(
      screen.getByRole('button', { name: 'Modifica la sezione Da fare' }),
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Elimina sezione' }),
    )
    expect(
      screen.getByRole('group', { name: 'Conferma eliminazione' }).textContent,
    ).toContain('con le sue 2 voci')
    await userEvent.click(screen.getByRole('button', { name: 'Sì, elimina' }))
    expect(repo.removeSection).toHaveBeenCalledWith(SECTION_ID)
    expect(apply).toHaveBeenCalledWith({
      table: 'sectionItems',
      kind: 'delete',
      id: ITEM_A,
    })
    expect(apply).toHaveBeenCalledWith({
      table: 'sections',
      kind: 'delete',
      id: SECTION_ID,
    })
  })

  it('deleting the project says that sections and items go too', async () => {
    open(PROJECT_ID)
    await userEvent.click(screen.getByRole('button', { name: 'Elimina' }))
    expect(
      screen.getByRole('group', { name: 'Conferma eliminazione' }).textContent,
    ).toContain('con tutte le sue sezioni e voci')
  })

  it('"Non è più un progetto" only without sections', async () => {
    open(PROJECT_ID)
    expect(
      screen.queryByRole('button', { name: 'Non è più un progetto' }),
    ).toBeNull()
    cleanup()
    actions.setProject.mockResolvedValue([])
    open(PROJECT_ID, [], [])
    await userEvent.click(
      screen.getByRole('button', { name: 'Non è più un progetto' }),
    )
    expect(actions.setProject).toHaveBeenCalledWith(project(), false)
  })
})

describe('an ordinary event', () => {
  it('a single event can become a project; a repeating one cannot', async () => {
    actions.setProject.mockResolvedValue([])
    open(single.id, [], [])
    await userEvent.click(
      screen.getByRole('button', { name: 'Trasforma in progetto' }),
    )
    expect(actions.setProject).toHaveBeenCalledWith(single, true)
    expect(screen.queryByText('Sezioni')).toBeNull()
  })
})
