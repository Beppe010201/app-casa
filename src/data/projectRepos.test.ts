import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from './errors.ts'
import { fieldDefinitionsRepo } from './fieldDefinitionsRepo.ts'
import {
  fieldRowSchema,
  parseSome,
  sectionItemRowSchema,
} from './projectRows.ts'
import { projectSectionsRepo } from './projectSectionsRepo.ts'
import { calendarTemplatesRepo, eventTemplatesRepo } from './templatesRepo.ts'
import {
  fakeQueries,
  ok,
  stepArgs,
  type QueryCall,
  type QueryResult,
} from './testing/fakeSupabase.ts'

const HOUSE = '33333333-3333-4333-8333-333333333333'
const CAL = '44444444-4444-4444-8444-444444444444'
const LIST = '45454545-4545-4545-8545-454545454545'
const EVENT = '46464646-4646-4646-8646-464646464646'
const SECTION = '47474747-4747-4747-8747-474747474747'
const NEW_ID = '77777777-7777-4777-8777-777777777777'
const ME = '11111111-1111-4111-8111-111111111111'
const T = '2026-12-14T10:00:00+00:00'

const client = vi.hoisted(() => ({ from: undefined as unknown }))
vi.mock('./supabaseClient.ts', () => ({ getSupabase: () => client }))
const mocks = vi.hoisted(() => ({ newId: vi.fn() }))
vi.mock('@/lib/ids.ts', () => ({ newId: mocks.newId }))

let answer: (call: QueryCall) => QueryResult
let calls: QueryCall[]

beforeEach(() => {
  vi.restoreAllMocks()
  mocks.newId.mockReturnValue(NEW_ID)
  const fake = fakeQueries((call) => answer(call))
  client.from = fake.from
  calls = fake.calls
})

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (error) {
    if (error instanceof DataError) return error.code
    throw error
  }
  throw new Error('expected a DataError')
}

const fieldRow = {
  id: NEW_ID,
  calendar_id: CAL,
  list_id: null,
  key: 'costo',
  label: 'Costo',
  field_type: 'number',
  options: { unit: '€' },
  required: false,
  position: 0,
  updated_at: T,
}

const sectionRow = {
  id: SECTION,
  event_id: EVENT,
  title: 'Da fare',
  section_type: 'checklist',
  body: null,
  position: 0,
  updated_at: T,
}

const itemRow = {
  id: NEW_ID,
  section_id: SECTION,
  text: 'Cambio di residenza',
  quantity: null,
  unit: null,
  checked: false,
  checked_by: null,
  checked_at: null,
  position: 0,
  created_at: T,
  updated_at: T,
}

const SPEC = {
  key: 'costo',
  label: 'Costo',
  type: 'number' as const,
  options: { unit: '€' },
  required: false,
}

describe('rows of Fase 5', () => {
  it('a field: damaged options read as none', () => {
    expect(fieldRowSchema.parse({ ...fieldRow, options: 'x' }).options).toEqual(
      {},
    )
  })

  it('lists skip a field of a type this version does not know', () => {
    const photo = { ...fieldRow, id: CAL, field_type: 'photo' }
    expect(parseSome(fieldRowSchema, [photo, fieldRow])).toHaveLength(1)
    expect(parseSome(fieldRowSchema, null)).toEqual([])
  })

  it('a section item: quantity sent as text', () => {
    expect(
      sectionItemRowSchema.parse({ ...itemRow, quantity: '2.500' }).quantity,
    ).toBe(2.5)
  })
})

describe('fieldDefinitionsRepo', () => {
  it('creates a field of a calendar with database column names', async () => {
    answer = () => ok(fieldRow)
    const field = await fieldDefinitionsRepo.create({
      householdId: HOUSE,
      owner: { calendarId: CAL },
      spec: SPEC,
      position: 0,
    })
    expect(field).toMatchObject({ calendarId: CAL, type: 'number' })
    expect(stepArgs(calls[0]!, 'insert')).toEqual([
      {
        id: NEW_ID,
        household_id: HOUSE,
        calendar_id: CAL,
        list_id: null,
        key: 'costo',
        label: 'Costo',
        field_type: 'number',
        options: { unit: '€' },
        required: false,
        position: 0,
      },
    ])
  })

  it('creates the fields of a list at once; none → no request', async () => {
    expect(await fieldDefinitionsRepo.createMany([])).toEqual([])
    expect(calls).toHaveLength(0)

    answer = () => ok([{ ...fieldRow, calendar_id: null, list_id: LIST }])
    const made = await fieldDefinitionsRepo.createMany([
      { householdId: HOUSE, owner: { listId: LIST }, spec: SPEC, position: 0 },
    ])
    expect(made[0]?.listId).toBe(LIST)
    const [rows] = stepArgs(calls[0]!, 'insert') as [Record<string, unknown>[]]
    expect(rows[0]).toMatchObject({ calendar_id: null, list_id: LIST })
  })

  it('changes only label, options, required, position', async () => {
    answer = () => ok({ ...fieldRow, label: 'Spesa' })
    await fieldDefinitionsRepo.update(NEW_ID, { label: 'Spesa' })
    expect(stepArgs(calls[0]!, 'update')).toEqual([{ label: 'Spesa' }])
  })

  it('a field deleted meanwhile → not_found', async () => {
    answer = () => ok(null)
    expect(
      await codeOf(fieldDefinitionsRepo.update(NEW_ID, { required: true })),
    ).toBe('not_found')
  })
})

describe('projectSectionsRepo', () => {
  it('creates a section with database column names', async () => {
    answer = () => ok(sectionRow)
    const section = await projectSectionsRepo.createSection({
      householdId: HOUSE,
      eventId: EVENT,
      title: 'Da fare',
      type: 'checklist',
      body: null,
      position: 0,
      id: SECTION,
    })
    expect(section).toMatchObject({ eventId: EVENT, type: 'checklist' })
    expect(stepArgs(calls[0]!, 'insert')).toEqual([
      {
        id: SECTION,
        household_id: HOUSE,
        event_id: EVENT,
        title: 'Da fare',
        section_type: 'checklist',
        body: null,
        position: 0,
      },
    ])
  })

  it('never sends who checked an item or when: the database writes them', async () => {
    answer = () => ok(itemRow)
    await projectSectionsRepo.createItem({
      householdId: HOUSE,
      sectionId: SECTION,
      text: 'Cambio di residenza',
      quantity: null,
      unit: null,
      position: 0,
    })
    const [row] = stepArgs(calls[0]!, 'insert') as [Record<string, unknown>]
    expect(row).not.toHaveProperty('checked_by')
    expect(row).not.toHaveProperty('checked_at')

    answer = () =>
      ok({ ...itemRow, checked: true, checked_by: ME, checked_at: T })
    const checked = await projectSectionsRepo.setItemChecked(NEW_ID, true)
    expect(checked.checkedBy).toBe(ME)
    expect(stepArgs(calls[1]!, 'update')).toEqual([{ checked: true }])
  })

  it('checking an item deleted meanwhile → not_found', async () => {
    answer = () => ok(null)
    expect(await codeOf(projectSectionsRepo.setItemChecked(NEW_ID, true))).toBe(
      'not_found',
    )
  })

  it('new order: one update per moved section', async () => {
    answer = () => ok(null)
    await projectSectionsRepo.setPositions('sections', [
      { id: SECTION, position: 1 },
      { id: NEW_ID, position: 0 },
    ])
    expect(calls.map((call) => call.table)).toEqual([
      'project_sections',
      'project_sections',
    ])
  })
})

describe('templates of events and calendars', () => {
  it('an event template is saved as "event", version 1', async () => {
    const content = {
      event: {
        title: 'Trasloco',
        description: null,
        color: null,
        calendarId: null,
        calendarName: null,
        noCalendar: true,
        allDay: true,
        days: 1,
        startTime: null,
        minutes: null,
        rrule: null,
        isProject: true,
      },
      customFields: {},
      sections: [],
    }
    answer = () =>
      ok({
        id: NEW_ID,
        name: 'Trasloco',
        description: null,
        payload: content,
        schema_version: 1,
        updated_at: T,
      })
    const template = await eventTemplatesRepo.create({
      householdId: HOUSE,
      name: 'Trasloco',
      description: null,
      content,
    })
    expect(template.content?.event.isProject).toBe(true)
    expect(stepArgs(calls[0]!, 'insert')).toEqual([
      expect.objectContaining({ target_type: 'event', schema_version: 1 }),
    ])
  })

  it('calendar templates are read by their kind', async () => {
    answer = () => ok([])
    await calendarTemplatesRepo.listAll(HOUSE)
    expect(
      calls[0]!.steps.some(
        (step) =>
          step.method === 'eq' &&
          step.args[0] === 'target_type' &&
          step.args[1] === 'calendar',
      ),
    ).toBe(true)
  })
})
