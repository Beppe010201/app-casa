// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from '@/data/errors.ts'
import type { ShoppingList } from '@/data/types.ts'
import { ListSettings } from './ListSettings.tsx'
import { HOUSE, list, LIST_ID } from './testing/fixtures.ts'

const repo = vi.hoisted(() => ({ update: vi.fn(), remove: vi.fn() }))
vi.mock('@/data/listsRepo.ts', () => ({ listsRepo: repo }))
const templates = vi.hoisted(() => ({ listAll: vi.fn() }))
vi.mock('@/data/templatesRepo.ts', () => ({ templatesRepo: templates }))
const route = vi.hoisted(() => ({ navigate: vi.fn() }))
vi.mock('@/app/useRoute.ts', () => route)

const apply = vi.fn()
const onClose = vi.fn()

function show(current: ShoppingList = list()) {
  render(
    <ListSettings
      householdId={HOUSE}
      list={current}
      items={[]}
      categories={[]}
      apply={apply}
      onClose={onClose}
    />,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  templates.listAll.mockResolvedValue([])
  repo.update.mockImplementation(async (id, changes) => ({
    ...list(),
    id,
    ...changes,
  }))
})
afterEach(cleanup)

describe('ListSettings', () => {
  it('renames the list and closes', async () => {
    show()
    const name = screen.getByLabelText('Nome della lista')
    await userEvent.clear(name)
    await userEvent.type(name, 'Spesa del sabato')
    await userEvent.click(screen.getByRole('button', { name: 'Rinomina' }))
    expect(repo.update).toHaveBeenCalledWith(LIST_ID, {
      name: 'Spesa del sabato',
    })
    expect(apply).toHaveBeenCalledWith(
      expect.objectContaining({ table: 'lists', kind: 'upsert' }),
    )
    expect(onClose).toHaveBeenCalled()
  })

  it('an empty name is refused', async () => {
    show()
    await userEvent.clear(screen.getByLabelText('Nome della lista'))
    await userEvent.click(screen.getByRole('button', { name: 'Rinomina' }))
    expect(screen.getByText('Inserisci il nome della lista')).toBeTruthy()
    expect(repo.update).not.toHaveBeenCalled()
  })

  it('archives, and restores an archived list', async () => {
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Archivia' }))
    expect(repo.update).toHaveBeenCalledWith(LIST_ID, { archived: true })
    cleanup()
    show(list({ archived: true }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Ripristina dall’archivio' }),
    )
    expect(repo.update).toHaveBeenLastCalledWith(LIST_ID, { archived: false })
  })

  it('deletes only after asking, then leaves the page without history', async () => {
    repo.remove.mockResolvedValue(undefined)
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Elimina lista' }))
    const confirm = screen.getByRole('group', { name: 'Conferma eliminazione' })
    expect(confirm.textContent).toContain(
      'Eliminare la lista “Spesa settimanale” con tutte le sue voci?',
    )
    await userEvent.click(within(confirm).getByRole('button', { name: 'No' }))
    expect(repo.remove).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Elimina lista' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sì, elimina' }))
    expect(repo.remove).toHaveBeenCalledWith(LIST_ID)
    expect(apply).toHaveBeenCalledWith({
      table: 'lists',
      kind: 'delete',
      id: LIST_ID,
    })
    expect(route.navigate).toHaveBeenCalledWith(
      { name: 'lists' },
      { replace: true },
    )
  })

  it('a failed delete shows why and stays on the list', async () => {
    repo.remove.mockRejectedValue(new DataError('not_allowed'))
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Elimina lista' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sì, elimina' }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Non hai i permessi per questa operazione.',
    )
    expect(route.navigate).not.toHaveBeenCalled()
  })

  it('"Chiudi" closes without saving', async () => {
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Chiudi' }))
    expect(onClose).toHaveBeenCalled()
    expect(repo.update).not.toHaveBeenCalled()
  })
})
