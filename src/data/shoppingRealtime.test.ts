import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shoppingRealtime, type ShoppingChange } from './shoppingRealtime.ts'

const HOUSE = '33333333-3333-4333-8333-333333333333'
const OTHER_HOUSE = '88888888-8888-4888-8888-888888888888'
const CAT = '66666666-6666-4666-8666-666666666666'

type Listener = {
  filter: { event: string; table: string; filter?: string }
  callback: (payload: unknown) => void
}

// Test-only stand-in for a realtime channel
function fakeChannel() {
  const listeners: Listener[] = []
  let statusCallback: (status: string) => void = () => {}
  const channel = {
    on(
      _type: string,
      filter: Listener['filter'],
      callback: Listener['callback'],
    ) {
      listeners.push({ filter, callback })
      return channel
    },
    subscribe(callback: (status: string) => void) {
      statusCallback = callback
      return channel
    },
  }
  const emit = (table: string, event: string, payload: object) => {
    for (const listener of listeners) {
      if (listener.filter.table === table && listener.filter.event === event) {
        listener.callback({ eventType: event, new: {}, old: {}, ...payload })
      }
    }
  }
  return {
    channel,
    listeners,
    emit,
    status: (status: string) => statusCallback(status),
  }
}

let fake: ReturnType<typeof fakeChannel>
const client = vi.hoisted(() => ({
  channel: vi.fn(),
  removeChannel: vi.fn(),
}))
vi.mock('./supabaseClient.ts', () => ({ getSupabase: () => client }))

beforeEach(() => {
  vi.resetAllMocks()
  fake = fakeChannel()
  client.channel.mockReturnValue(fake.channel)
  client.removeChannel.mockResolvedValue('ok')
})

const categoryRow = {
  id: CAT,
  household_id: HOUSE,
  name: 'Pane',
  icon: '🥖',
  color: '#d97706',
  position: 1,
  created_at: '2026-12-08T10:00:00+00:00',
  updated_at: '2026-12-08T10:00:00+00:00',
  created_by: null,
}

function start() {
  const changes: ShoppingChange[] = []
  const statuses: string[] = []
  const stop = shoppingRealtime.subscribe(HOUSE, {
    onChange: (change) => changes.push(change),
    onStatus: (status) => statuses.push(status),
  })
  return { changes, statuses, stop }
}

describe('shoppingRealtime.subscribe', () => {
  it('listens to the 5 tables; additions and changes only for this house', () => {
    start()
    const tables = new Set(fake.listeners.map((l) => l.filter.table))
    expect(tables).toEqual(
      new Set([
        'shopping_categories',
        'lists',
        'list_items',
        'products',
        'field_definitions',
      ]),
    )
    expect(fake.listeners).toHaveLength(15)
    for (const { filter } of fake.listeners) {
      if (filter.event === 'DELETE') expect(filter.filter).toBeUndefined()
      else expect(filter.filter).toBe(`household_id=eq.${HOUSE}`)
    }
  })

  it('turns a database row into an app object', () => {
    const { changes } = start()
    fake.emit('shopping_categories', 'UPDATE', { new: categoryRow })
    expect(changes).toEqual([
      {
        table: 'categories',
        kind: 'upsert',
        row: {
          id: CAT,
          name: 'Pane',
          icon: '🥖',
          color: '#d97706',
          position: 1,
          updatedAt: '2026-12-08T10:00:00.000Z',
        },
      },
    ])
  })

  it('a deletion carries only the id', () => {
    const { changes } = start()
    fake.emit('list_items', 'DELETE', { old: { id: CAT } })
    expect(changes).toEqual([{ table: 'items', kind: 'delete', id: CAT }])
  })

  it('ignores rows of another house and damaged rows', () => {
    const { changes } = start()
    fake.emit('shopping_categories', 'INSERT', {
      new: { ...categoryRow, household_id: OTHER_HOUSE },
    })
    fake.emit('shopping_categories', 'INSERT', {
      new: { ...categoryRow, position: 'primo' },
    })
    fake.emit('list_items', 'DELETE', { old: {} })
    expect(changes).toEqual([])
  })

  it('reports when changes arrive and when they do not', () => {
    const { statuses } = start()
    fake.status('SUBSCRIBED')
    fake.status('CHANNEL_ERROR')
    fake.status('SUBSCRIBED')
    expect(statuses).toEqual(['live', 'offline', 'live'])
  })

  it('after stopping: channel removed, nothing more is delivered', () => {
    const { changes, statuses, stop } = start()
    stop()
    expect(client.removeChannel).toHaveBeenCalledWith(fake.channel)
    fake.emit('shopping_categories', 'UPDATE', { new: categoryRow })
    fake.status('CLOSED')
    expect(changes).toEqual([])
    expect(statuses).toEqual([])
  })
})
