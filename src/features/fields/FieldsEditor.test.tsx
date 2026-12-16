// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FieldDefinition } from '@/data/types.ts'
import { CAL_ID, field } from '@/features/calendar/testing/fixtures.ts'
import { CustomFieldRows } from './CustomFieldValues.tsx'
import { customFieldsLine } from './customFieldsLine.ts'
import { FieldsEditor } from './FieldsEditor.tsx'

const repo = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  setPositions: vi.fn(),
}))
vi.mock('@/data/fieldDefinitionsRepo.ts', () => ({
  fieldDefinitionsRepo: repo,
}))
const ids = vi.hoisted(() => ({ newId: vi.fn() }))
vi.mock('@/lib/ids.ts', () => ({ newId: ids.newId }))

const HOUSE = '33333333-3333-4333-8333-333333333333'
const COST = field()
const COMPANY = field({
  id: '7e7e7e7e-7e7e-4e7e-8e7e-7e7e7e7e7e7e',
  key: 'ditta',
  label: 'Ditta',
  type: 'text',
  options: {},
  position: 1,
})

const apply = vi.fn()
const reload = vi.fn()

function show(fields: FieldDefinition[] = [COST, COMPANY]) {
  render(
    <FieldsEditor
      householdId={HOUSE}
      owner={{ calendarId: CAL_ID }}
      fields={fields}
      valuesOf="negli eventi"
      apply={apply}
      reload={reload}
    />,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
})
afterEach(cleanup)

describe('FieldsEditor', () => {
  it('lists the fields with their type', () => {
    show()
    expect(screen.getByText('Numero (€)')).toBeTruthy()
    expect(screen.getByText('Testo breve')).toBeTruthy()
  })

  it('adds a choice field with a key made from its name', async () => {
    const saved = field({
      id: '7f7f7f7f-7f7f-4f7f-8f7f-7f7f7f7f7f7f',
      key: 'urgenza',
      label: 'Urgenza',
      type: 'single_choice',
      options: { choices: ['Alta', 'Bassa'] },
      position: 2,
    })
    repo.create.mockResolvedValue(saved)
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Nuovo campo' }))
    const form = screen.getByRole('form', { name: 'Nuovo campo' })
    await userEvent.type(within(form).getByLabelText('Nome'), 'Urgenza')
    await userEvent.selectOptions(
      within(form).getByLabelText('Tipo'),
      'single_choice',
    )
    await userEvent.type(
      within(form).getByLabelText('Scelte, una per riga'),
      'Alta{Enter}Bassa',
    )
    await userEvent.click(
      within(form).getByRole('button', { name: 'Aggiungi campo' }),
    )
    expect(repo.create).toHaveBeenCalledWith({
      householdId: HOUSE,
      owner: { calendarId: CAL_ID },
      spec: {
        key: 'urgenza',
        label: 'Urgenza',
        type: 'single_choice',
        options: { choices: ['Alta', 'Bassa'] },
        required: false,
      },
      position: 2,
    })
    expect(apply).toHaveBeenCalledWith({
      table: 'fields',
      kind: 'upsert',
      row: saved,
    })
  })

  it('the type of an existing field cannot change', async () => {
    show()
    await userEvent.click(
      screen.getByRole('button', { name: 'Modifica Costo' }),
    )
    const type = screen.getByLabelText('Tipo') as HTMLSelectElement
    expect(type.disabled).toBe(true)
  })

  it('deleting asks first and says the values go away', async () => {
    repo.remove.mockResolvedValue(undefined)
    show()
    await userEvent.click(
      screen.getByRole('button', { name: 'Modifica Ditta' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Elimina campo' }))
    expect(
      screen.getByRole('group', { name: 'Conferma eliminazione' }).textContent,
    ).toContain('I valori già scritti negli eventi spariscono')
    expect(repo.remove).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Sì, elimina' }))
    expect(repo.remove).toHaveBeenCalledWith(COMPANY.id)
    expect(apply).toHaveBeenCalledWith({
      table: 'fields',
      kind: 'delete',
      id: COMPANY.id,
    })
  })

  it('moves a field down: shown at once, then saved', async () => {
    repo.setPositions.mockResolvedValue(undefined)
    show()
    await userEvent.click(
      screen.getByRole('button', { name: 'Sposta giù: Costo' }),
    )
    expect(repo.setPositions).toHaveBeenCalledWith([
      { id: COMPANY.id, position: 0 },
      { id: COST.id, position: 1 },
    ])
    expect(apply).toHaveBeenCalledTimes(2)
  })
})

describe('showing values', () => {
  const LINK = field({
    id: '80808080-8080-4080-8080-808080808080',
    key: 'sito',
    label: 'Sito',
    type: 'link',
    options: {},
  })

  it('links open in a new tab; unsafe addresses are not shown', () => {
    render(
      <dl>
        <CustomFieldRows
          fields={[COST, LINK]}
          values={{ costo: 120, sito: 'https://example.com/a' }}
        />
      </dl>,
    )
    const link = screen.getByRole('link', { name: 'https://example.com/a' })
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(screen.getByText('120 €')).toBeTruthy()
    cleanup()

    render(
      <dl>
        <CustomFieldRows
          fields={[LINK]}
          values={{ sito: 'javascript:alert(1)' }}
        />
      </dl>,
    )
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('one short line for the rows of a list', () => {
    expect(
      customFieldsLine([COST, COMPANY], {
        costo: 12.5,
        ditta: 'Rossi\nsrl',
      }),
    ).toBe('Costo: 12,50 € · Ditta: Rossi srl')
    expect(customFieldsLine([COST], {})).toBe('')
  })
})
