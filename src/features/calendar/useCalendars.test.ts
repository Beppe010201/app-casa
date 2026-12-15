// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataError } from '@/data/errors.ts'
import { localStore } from '@/data/local/localStore.ts'
import {
  calendar,
  CANCELLED,
  EVENT_ID,
  field,
  project,
  section,
  sectionItem,
  status,
  weeklyEvent,
} from './testing/fixtures.ts'
import { useCalendars } from './useCalendars.ts'

const repos = vi.hoisted(() => ({
  calendars: { listAll: vi.fn() },
  events: {
    listAll: vi.fn(),
    listExceptions: vi.fn(),
    listStatuses: vi.fn(),
    setDone: vi.fn(),
  },
  profile: { getHiddenCalendars: vi.fn(), setHiddenCalendars: vi.fn() },
  wasteTypes: { listAll: vi.fn() },
  fields: { listAll: vi.fn() },
  sections: {
    listSections: vi.fn(),
    listItems: vi.fn(),
    setItemChecked: vi.fn(),
  },
}))
vi.mock('@/data/fieldDefinitionsRepo.ts', () => ({
  fieldDefinitionsRepo: repos.fields,
}))
vi.mock('@/data/projectSectionsRepo.ts', () => ({
  projectSectionsRepo: repos.sections,
}))
vi.mock('@/data/wasteTypesRepo.ts', () => ({
  wasteTypesRepo: repos.wasteTypes,
}))
vi.mock('@/data/calendarsRepo.ts', () => ({ calendarsRepo: repos.calendars }))
vi.mock('@/data/eventsRepo.ts', () => ({ eventsRepo: repos.events }))
vi.mock('@/data/profileRepo.ts', () => ({ profileRepo: repos.profile }))
vi.mock('@/data/calendarRealtime.ts', () => ({
  calendarRealtime: { subscribe: () => () => undefined },
}))

const USER = '11111111-1111-4111-8111-111111111111'
const HOUSE = '33333333-3333-4333-8333-333333333333'
const HIDDEN_CAL = '55555555-5555-4555-8555-555555555555'

const ITEM_ID = '77777777-0000-4000-8000-000000000001'

const DATA = {
  calendars: [calendar()],
  events: [weeklyEvent(), project()],
  exceptions: [CANCELLED],
  statuses: [status('2027-01-04', true)],
  wasteTypes: [],
  fields: [field()],
  sections: [section()],
  sectionItems: [sectionItem(ITEM_ID, 'Cambio di residenza')],
}

function online() {
  repos.calendars.listAll.mockResolvedValue(DATA.calendars)
  repos.events.listAll.mockResolvedValue(DATA.events)
  repos.events.listExceptions.mockResolvedValue(DATA.exceptions)
  repos.events.listStatuses.mockResolvedValue(DATA.statuses)
  repos.wasteTypes.listAll.mockResolvedValue(DATA.wasteTypes)
  repos.fields.listAll.mockResolvedValue(DATA.fields)
  repos.sections.listSections.mockResolvedValue(DATA.sections)
  repos.sections.listItems.mockResolvedValue(DATA.sectionItems)
  repos.profile.getHiddenCalendars.mockResolvedValue([HIDDEN_CAL])
}

function offline() {
  for (const repo of Object.values(repos)) {
    for (const call of Object.values(repo)) {
      call.mockRejectedValue(new DataError('network'))
    }
  }
}

beforeEach(() => {
  vi.resetAllMocks()
})

afterEach(async () => {
  await localStore.remove(USER)
})

describe('useCalendars', () => {
  it('online: shows the server data and keeps a copy and the filter on the device', async () => {
    online()
    const { result } = renderHook(() => useCalendars(USER, HOUSE))
    await waitFor(() =>
      expect(result.current.state.hidden).toEqual([HIDDEN_CAL]),
    )
    expect(result.current.state.events).toEqual(DATA.events)
    const local = localStore.forUser(USER)
    await waitFor(async () =>
      expect(await local.readHiddenCalendars()).toEqual([HIDDEN_CAL]),
    )
    expect(await local.readCalendars()).toEqual(DATA)
  })

  it('offline: opens from the copy on the device, with its filter, without errors', async () => {
    const local = localStore.forUser(USER)
    await local.saveCalendars(DATA)
    await local.saveHiddenCalendars([HIDDEN_CAL])
    offline()

    const { result } = renderHook(() => useCalendars(USER, HOUSE))
    await waitFor(() =>
      expect(result.current.state.events).toEqual(DATA.events),
    )
    expect(result.current.state.hidden).toEqual([HIDDEN_CAL])
    await waitFor(() => expect(repos.events.listAll).toHaveBeenCalled())
    await act(async () => undefined)
    expect(result.current.state.loadError).toBeNull()
  })

  it('offline without a copy: the error is shown', async () => {
    offline()
    const { result } = renderHook(() => useCalendars(USER, HOUSE))
    await waitFor(() =>
      expect(result.current.state.loadError).toMatch(/Connessione assente/),
    )
  })

  it('offline: "done" is shown at once and waits in the queue', async () => {
    const local = localStore.forUser(USER)
    await local.saveCalendars(DATA)
    offline()

    const { result } = renderHook(() => useCalendars(USER, HOUSE))
    await waitFor(() => expect(result.current.state.statuses).toHaveLength(1))
    await act(() => result.current.setDone(EVENT_ID, '2027-01-11', true))
    await act(() => result.current.setDone(EVENT_ID, '2027-01-04', false))

    const shown = result.current.state.statuses ?? []
    expect(shown.find((s) => s.occurrenceKey === '2027-01-11')).toMatchObject({
      done: true,
      doneBy: USER,
    })
    expect(shown.find((s) => s.occurrenceKey === '2027-01-04')).toMatchObject({
      done: false,
      doneBy: null,
    })
    expect(result.current.sync.pending).toHaveLength(2)
    expect((await local.readQueue()).queue).toHaveLength(2)
  })

  it('back online: the queued "done" is sent and the server answer replaces it', async () => {
    const local = localStore.forUser(USER)
    await local.saveCalendars(DATA)
    await local.enqueue(
      {
        kind: 'occurrence.done',
        id: '66666666-6666-4666-8666-666666666666',
        householdId: HOUSE,
        eventId: EVENT_ID,
        occurrenceKey: '2027-01-11',
        done: true,
      },
      '2026-12-10T08:00:00.000Z',
    )
    online()
    // The server read may still have the old version: the newer one stays
    const before = status('2027-01-11', false)
    repos.events.listStatuses.mockResolvedValue([...DATA.statuses, before])
    const answer = status('2027-01-11', true, {
      doneAt: '2026-12-10T11:00:00.000Z',
      updatedAt: '2026-12-10T11:00:00.000Z',
    })
    repos.events.setDone.mockResolvedValue(answer)

    const { result } = renderHook(() => useCalendars(USER, HOUSE))
    await waitFor(() =>
      expect(result.current.state.statuses).toContainEqual(answer),
    )
    expect(result.current.sync.pending).toEqual([])
    expect((await local.readCalendars())?.statuses).toContainEqual(answer)
  })

  it('offline: a section item is checked at once and waits in the queue', async () => {
    const local = localStore.forUser(USER)
    await local.saveCalendars(DATA)
    offline()

    const { result } = renderHook(() => useCalendars(USER, HOUSE))
    await waitFor(() =>
      expect(result.current.state.sectionItems).toHaveLength(1),
    )
    await act(() => result.current.setItemChecked(ITEM_ID, true))

    expect(result.current.state.sectionItems?.[0]).toMatchObject({
      id: ITEM_ID,
      checked: true,
      checkedBy: USER,
    })
    expect((await local.readQueue()).queue).toHaveLength(1)
  })

  it('back online: the queued check is sent and the answer replaces it', async () => {
    const local = localStore.forUser(USER)
    await local.saveCalendars(DATA)
    await local.enqueue(
      { kind: 'sectionItem.check', id: ITEM_ID, checked: true },
      '2026-12-10T08:00:00.000Z',
    )
    online()
    const answer = sectionItem(ITEM_ID, 'Cambio di residenza', {
      checked: true,
      checkedBy: USER,
      checkedAt: '2026-12-10T11:00:00.000Z',
      updatedAt: '2026-12-10T11:00:00.000Z',
    })
    repos.sections.setItemChecked.mockResolvedValue(answer)

    const { result } = renderHook(() => useCalendars(USER, HOUSE))
    await waitFor(() =>
      expect(result.current.state.sectionItems).toContainEqual(answer),
    )
    expect(repos.sections.setItemChecked).toHaveBeenCalledWith(ITEM_ID, true)
    expect(result.current.sync.pending).toEqual([])
  })
})
