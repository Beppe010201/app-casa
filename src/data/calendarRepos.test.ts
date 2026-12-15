import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  calendarRowSchema,
  eventRowSchema,
  exceptionRowSchema,
} from './calendarRows.ts'
import { toCalendarChange } from './calendarRealtime.ts'
import { calendarsRepo } from './calendarsRepo.ts'
import { DataError } from './errors.ts'
import { eventsRepo } from './eventsRepo.ts'
import {
  fail,
  fakeQueries,
  hasFilter,
  ok,
  stepArgs,
  type QueryCall,
  type QueryResult,
} from './testing/fakeSupabase.ts'

const HOUSE = '33333333-3333-4333-8333-333333333333'
const CAL = '44444444-4444-4444-8444-444444444444'
const EVENT = '55555555-5555-4555-8555-555555555555'
const ME = '66666666-6666-4666-8666-666666666666'
const NEW_ID = '77777777-7777-4777-8777-777777777777'
const T = '2026-12-10T10:00:00+00:00'
const TZ = '2026-12-10T10:00:00.000Z'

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

const calendarRow = {
  id: CAL,
  name: 'Casa',
  icon: '🏠',
  color: '#0d9488',
  position: 0,
  visibility: 'shared',
  kind: 'standard',
  owner_id: null,
  track_done: false,
  template_id: null,
  updated_at: T,
}

const timedRow = {
  id: EVENT,
  calendar_id: CAL,
  title: 'Idraulico',
  color: null,
  description: null,
  all_day: false,
  start_at: '2027-03-28 07:00:00+00',
  end_at: '2027-03-28T08:00:00+00:00',
  start_date: null,
  end_date: null,
  timezone: 'Europe/Rome',
  rrule: null,
  rdates: null,
  waste_type_id: null,
  is_project: false,
  custom_fields: {},
  template_id: null,
  created_at: T,
  updated_at: T,
}

const allDayRow = {
  ...timedRow,
  all_day: true,
  start_at: null,
  end_at: null,
  start_date: '2027-01-04',
  end_date: '2027-01-05',
  rrule: 'FREQ=WEEKLY;BYDAY=MO',
}

const statusRow = {
  id: NEW_ID,
  event_id: EVENT,
  occurrence_key: '2027-01-04',
  done: true,
  done_by: ME,
  done_at: T,
  updated_at: T,
}

describe('calendar rows', () => {
  it('a calendar', () => {
    expect(calendarRowSchema.parse(calendarRow)).toEqual({
      id: CAL,
      name: 'Casa',
      icon: '🏠',
      color: '#0d9488',
      position: 0,
      visibility: 'shared',
      kind: 'standard',
      ownerId: null,
      trackDone: false,
      templateId: null,
      updatedAt: TZ,
    })
  })

  it('a project with its fields and template', () => {
    const row = {
      ...allDayRow,
      rrule: null,
      is_project: true,
      custom_fields: { costo: 120 },
      template_id: NEW_ID,
    }
    expect(eventRowSchema.parse(row)).toMatchObject({
      isProject: true,
      customFields: { costo: 120 },
      templateId: NEW_ID,
    })
  })

  it('a timed event: instants in one ISO form', () => {
    expect(eventRowSchema.parse(timedRow).timing).toEqual({
      allDay: false,
      startAt: '2027-03-28T07:00:00.000Z',
      endAt: '2027-03-28T08:00:00.000Z',
      timezone: 'Europe/Rome',
    })
  })

  it('an all-day event: days', () => {
    const event = eventRowSchema.parse(allDayRow)
    expect(event.timing).toEqual({
      allDay: true,
      startDate: '2027-01-04',
      endDate: '2027-01-05',
    })
    expect(event.rrule).toBe('FREQ=WEEKLY;BYDAY=MO')
  })

  it('a waste calendar; an unknown kind reads as standard', () => {
    expect(
      calendarRowSchema.parse({ ...calendarRow, kind: 'waste' }).kind,
    ).toBe('waste')
    expect(
      calendarRowSchema.parse({ ...calendarRow, kind: 'birthdays' }).kind,
    ).toBe('standard')
  })

  it('a collection with chosen dates', () => {
    const event = eventRowSchema.parse({
      ...allDayRow,
      rrule: null,
      rdates: ['2027-01-04', '2027-01-18'],
      waste_type_id: NEW_ID,
    })
    expect(event.rdates).toEqual(['2027-01-04', '2027-01-18'])
    expect(event.wasteTypeId).toBe(NEW_ID)
    expect(
      eventRowSchema.safeParse({ ...allDayRow, rdates: ['2027-02-30'] })
        .success,
    ).toBe(false)
  })

  it('inconsistent times are refused', () => {
    expect(
      eventRowSchema.safeParse({ ...timedRow, end_at: null }).success,
    ).toBe(false)
    expect(
      eventRowSchema.safeParse({ ...allDayRow, start_date: '2027-02-30' })
        .success,
    ).toBe(false)
  })

  it('exceptions: cancelled, moved, moved without times', () => {
    const base = {
      id: NEW_ID,
      event_id: EVENT,
      occurrence_key: '2027-01-11',
      new_start_at: null,
      new_end_at: null,
      new_start_date: null,
      new_end_date: null,
      updated_at: T,
    }
    expect(
      exceptionRowSchema.parse({ ...base, action: 'cancelled' }),
    ).toMatchObject({
      action: 'cancelled',
      occurrenceKey: '2027-01-11',
    })
    expect(
      exceptionRowSchema.parse({
        ...base,
        action: 'moved',
        new_start_date: '2027-01-13',
        new_end_date: '2027-01-13',
      }),
    ).toMatchObject({
      action: 'moved',
      timing: { allDay: true, startDate: '2027-01-13', endDate: '2027-01-13' },
    })
    expect(
      exceptionRowSchema.safeParse({ ...base, action: 'moved' }).success,
    ).toBe(false)
  })
})

describe('calendarsRepo', () => {
  it('reads the calendars of the house, in order', async () => {
    answer = () => ok([calendarRow])
    expect(await calendarsRepo.listAll(HOUSE)).toHaveLength(1)
    expect(calls[0]!.table).toBe('calendars')
    expect(stepArgs(calls[0]!, 'eq')).toEqual(['household_id', HOUSE])
    expect(stepArgs(calls[0]!, 'order')).toEqual(['position'])
  })

  it('creates with database column names, never the owner', async () => {
    answer = () => ok(calendarRow)
    await calendarsRepo.create({
      householdId: HOUSE,
      name: 'Faccende',
      icon: '🧹',
      color: '#16a34a',
      visibility: 'private',
      trackDone: true,
      position: 2,
    })
    expect(stepArgs(calls[0]!, 'insert')).toEqual([
      {
        id: NEW_ID,
        household_id: HOUSE,
        position: 2,
        name: 'Faccende',
        icon: '🧹',
        color: '#16a34a',
        visibility: 'private',
        track_done: true,
      },
    ])
  })

  it('a calendar not found (deleted on another device)', async () => {
    answer = () => ok(null)
    expect(await codeOf(calendarsRepo.update(CAL, { name: 'X' }))).toBe(
      'not_found',
    )
  })
})

describe('eventsRepo: events', () => {
  it('creates a timed event with the time zone', async () => {
    answer = () => ok(timedRow)
    await eventsRepo.create({
      householdId: HOUSE,
      calendarId: CAL,
      title: 'Idraulico',
      color: null,
      description: null,
      rrule: null,
      rdates: null,
      wasteTypeId: null,
      timing: {
        allDay: false,
        startAt: '2027-03-28T07:00:00.000Z',
        endAt: '2027-03-28T08:00:00.000Z',
        timezone: 'Europe/Rome',
      },
    })
    expect(stepArgs(calls[0]!, 'insert')).toEqual([
      {
        id: NEW_ID,
        household_id: HOUSE,
        calendar_id: CAL,
        title: 'Idraulico',
        color: null,
        description: null,
        all_day: false,
        start_at: '2027-03-28T07:00:00.000Z',
        end_at: '2027-03-28T08:00:00.000Z',
        start_date: null,
        end_date: null,
        timezone: 'Europe/Rome',
        rrule: null,
        rdates: null,
        waste_type_id: null,
      },
    ])
  })

  it('turning an event into all-day clears the instants', async () => {
    answer = () => ok(allDayRow)
    await eventsRepo.update(EVENT, {
      timing: { allDay: true, startDate: '2027-01-04', endDate: '2027-01-05' },
    })
    expect(stepArgs(calls[0]!, 'update')).toEqual([
      {
        all_day: true,
        start_date: '2027-01-04',
        end_date: '2027-01-05',
        start_at: null,
        end_at: null,
      },
    ])
  })

  it('a time refused by the database', async () => {
    answer = () => fail('23514', 'check constraint')
    expect(await codeOf(eventsRepo.update(EVENT, { title: 'X' }))).toBe(
      'invalid_request',
    )
  })
})

describe('eventsRepo: exceptions and "done"', () => {
  it('a new exception: update finds nothing, then insert', async () => {
    answer = (call) =>
      stepArgs(call, 'update')
        ? ok(null)
        : ok({
            id: NEW_ID,
            event_id: EVENT,
            occurrence_key: '2027-01-11',
            action: 'cancelled',
            new_start_at: null,
            new_end_at: null,
            new_start_date: null,
            new_end_date: null,
            updated_at: T,
          })
    const result = await eventsRepo.setException(HOUSE, EVENT, '2027-01-11', {
      action: 'cancelled',
    })
    expect(result.action).toBe('cancelled')
    expect(hasFilter(calls[0]!, 'eq', 'occurrence_key')).toBe(true)
    expect(stepArgs(calls[1]!, 'insert')).toEqual([
      {
        id: NEW_ID,
        household_id: HOUSE,
        event_id: EVENT,
        occurrence_key: '2027-01-11',
        action: 'cancelled',
        new_start_at: null,
        new_end_at: null,
        new_start_date: null,
        new_end_date: null,
      },
    ])
  })

  it('"done" on an occurrence without a status adds it', async () => {
    answer = (call) => (stepArgs(call, 'update') ? ok(null) : ok(statusRow))
    const status = await eventsRepo.setDone({
      householdId: HOUSE,
      eventId: EVENT,
      occurrenceKey: '2027-01-04',
      done: true,
      id: NEW_ID,
    })
    expect(status).toMatchObject({ done: true, doneBy: ME })
    expect(calls).toHaveLength(2)
    expect(stepArgs(calls[1]!, 'insert')).toEqual([
      {
        id: NEW_ID,
        household_id: HOUSE,
        event_id: EVENT,
        occurrence_key: '2027-01-04',
        done: true,
      },
    ])
  })

  it('"done" on an occurrence with a status changes it (one request)', async () => {
    answer = () =>
      ok({ ...statusRow, done: false, done_by: null, done_at: null })
    const status = await eventsRepo.setDone({
      householdId: HOUSE,
      eventId: EVENT,
      occurrenceKey: '2027-01-04',
      done: false,
    })
    expect(status.done).toBe(false)
    expect(calls).toHaveLength(1)
    expect(stepArgs(calls[0]!, 'update')).toEqual([{ done: false }])
  })

  it('added meanwhile on another device: the insert clashes, the update is retried', async () => {
    let updates = 0
    answer = (call) => {
      if (stepArgs(call, 'update')) {
        updates += 1
        return updates === 1 ? ok(null) : ok(statusRow)
      }
      return fail('23505', 'duplicate key')
    }
    const status = await eventsRepo.setDone({
      householdId: HOUSE,
      eventId: EVENT,
      occurrenceKey: '2027-01-04',
      done: true,
    })
    expect(status.done).toBe(true)
    expect(calls).toHaveLength(3)
  })

  it('the event was deleted: not found', async () => {
    answer = (call) =>
      stepArgs(call, 'update') ? ok(null) : fail('23503', 'fk')
    expect(
      await codeOf(
        eventsRepo.setDone({
          householdId: HOUSE,
          eventId: EVENT,
          occurrenceKey: '2027-01-04',
          done: true,
        }),
      ),
    ).toBe('not_found')
  })
})

describe('calendar realtime', () => {
  it('a change of this house becomes an upsert; others are ignored', () => {
    const payload = {
      eventType: 'INSERT',
      new: { ...calendarRow, household_id: HOUSE },
      old: {},
    }
    expect(
      toCalendarChange('calendars', calendarRowSchema, HOUSE, payload),
    ).toMatchObject({
      table: 'calendars',
      kind: 'upsert',
      row: { id: CAL },
    })
    expect(
      toCalendarChange('calendars', calendarRowSchema, 'altra-casa', payload),
    ).toBeNull()
  })

  it('a deletion carries only the id', () => {
    expect(
      toCalendarChange('events', eventRowSchema, HOUSE, {
        eventType: 'DELETE',
        new: {},
        old: { id: EVENT },
      }),
    ).toEqual({ table: 'events', kind: 'delete', id: EVENT })
  })

  it('a damaged row is ignored', () => {
    expect(
      toCalendarChange('events', eventRowSchema, HOUSE, {
        eventType: 'UPDATE',
        new: { ...timedRow, household_id: HOUSE, start_at: null },
        old: {},
      }),
    ).toBeNull()
  })
})
