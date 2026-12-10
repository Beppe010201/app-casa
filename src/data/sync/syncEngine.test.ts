// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { item, LIST_ID } from '@/features/shopping/testing/fixtures.ts'
import type { ShoppingChange } from '../shoppingRealtime.ts'
import type { PendingOperation, QueuedOperation } from './operations.ts'
import type { SendOutcome } from './sendOperation.ts'
import {
  createSyncEngine,
  RETRY_DELAYS_MS,
  type Discarded,
  type SyncStatus,
} from './syncEngine.ts'

const USER = '11111111-1111-4111-8111-111111111111'

/** The queue in memory, like the one on the device. */
function memoryStore() {
  let queue: QueuedOperation[] = []
  let next = 1
  const finished: { seq: number; change: ShoppingChange | null }[] = []
  return {
    finished,
    queue: () => queue,
    store: {
      enqueue: vi.fn(async (operation: PendingOperation, queuedAt: string) => {
        const entry = { seq: next++, operation, queuedAt, attempts: 0 }
        queue.push(entry)
        return entry
      }),
      readQueue: vi.fn(async () => ({
        queue: queue.map((entry) => ({ ...entry })),
        unreadable: 0,
      })),
      finish: vi.fn(async (seq: number, change: ShoppingChange | null) => {
        queue = queue.filter((entry) => entry.seq !== seq)
        finished.push({ seq, change })
      }),
      countAttempt: vi.fn(async (seq: number) => {
        queue = queue.map((entry) =>
          entry.seq === seq
            ? { ...entry, attempts: entry.attempts + 1 }
            : entry,
        )
      }),
    },
  }
}

const check = (id: string): PendingOperation => ({
  kind: 'item.check',
  id,
  listId: LIST_ID,
  checked: true,
})

const ID_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const ID_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

function setup(send: (operation: PendingOperation) => Promise<SendOutcome>) {
  const memory = memoryStore()
  const synced: ShoppingChange[] = []
  const discarded: Discarded[] = []
  const statuses: SyncStatus[] = []
  const sendSpy = vi.fn(send)
  const engine = createSyncEngine(
    USER,
    memory.store,
    {
      onSynced: (change) => synced.push(change),
      onDiscarded: (entry) => discarded.push(entry),
      onStatus: (status) => statuses.push(status),
    },
    {
      send: sendSpy,
      now: () => new Date('2026-12-10T08:00:00.000Z'),
      exclusive: (task) => task(),
    },
  )
  return { memory, engine, synced, discarded, statuses, sendSpy }
}

const done = (id: string): SendOutcome => ({
  kind: 'done',
  change: {
    table: 'items',
    kind: 'upsert',
    row: item(id, 'Voce', { checked: true }),
  },
})

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('sync engine', () => {
  it('sends the queue in order and hands over the server answers', async () => {
    const { engine, memory, synced, sendSpy } = setup(async (operation) =>
      done(operation.kind === 'item.check' ? operation.id : ''),
    )
    await engine.enqueue(check(ID_A))
    await engine.enqueue(check(ID_B))
    await vi.runAllTimersAsync()

    expect(sendSpy.mock.calls.map(([operation]) => operation)).toEqual([
      check(ID_A),
      check(ID_B),
    ])
    expect(
      synced.map((change) => change.kind === 'upsert' && change.row.id),
    ).toEqual([ID_A, ID_B])
    expect(memory.queue()).toEqual([])
    expect(engine.status()).toEqual({
      pending: [],
      sending: false,
      retrying: false,
    })
  })

  it('shows a new change as pending at once, with the time it was made', async () => {
    const { engine } = setup(() => new Promise(() => {}))
    await engine.enqueue(check(ID_A))
    expect(engine.status().pending).toEqual([
      {
        seq: 1,
        operation: check(ID_A),
        queuedAt: '2026-12-10T08:00:00.000Z',
        attempts: 0,
      },
    ])
  })

  it('without a connection it stops at that change, keeps the order and waits longer each time', async () => {
    let online = false
    const { engine, memory, sendSpy } = setup(async (operation) =>
      online
        ? done(operation.kind === 'item.check' ? operation.id : '')
        : { kind: 'retry' },
    )
    await engine.enqueue(check(ID_A))
    await engine.enqueue(check(ID_B))
    await vi.advanceTimersByTimeAsync(0)

    // Only the first one was tried: the second never overtakes it
    expect(sendSpy).toHaveBeenCalledTimes(1)
    expect(engine.status().retrying).toBe(true)
    expect(memory.queue().map((entry) => entry.attempts)).toEqual([1, 0])

    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]!)
    expect(sendSpy).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[1]! - 1)
    expect(sendSpy).toHaveBeenCalledTimes(2)

    online = true
    await vi.advanceTimersByTimeAsync(1)
    expect(memory.queue()).toEqual([])
    expect(engine.status().retrying).toBe(false)
  })

  it('when the connection comes back it tries at once', async () => {
    let online = false
    const { engine, memory } = setup(async () =>
      online ? done(ID_A) : { kind: 'retry' },
    )
    engine.start()
    await engine.enqueue(check(ID_A))
    await vi.advanceTimersByTimeAsync(0)
    expect(memory.queue()).toHaveLength(1)

    online = true
    globalThis.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(0)
    expect(memory.queue()).toEqual([])
    engine.stop()
  })

  it('discarded changes leave the queue and are reported; the next ones go on', async () => {
    const { engine, memory, discarded, synced } = setup(async (operation) =>
      operation.kind === 'item.check' && operation.id === ID_A
        ? { kind: 'discard', reason: 'gone' }
        : done(ID_B),
    )
    await engine.enqueue(check(ID_A))
    await engine.enqueue(check(ID_B))
    await vi.runAllTimersAsync()

    expect(discarded).toEqual([{ reason: 'gone', operation: check(ID_A) }])
    expect(synced).toHaveLength(1)
    expect(memory.finished.map((entry) => entry.seq)).toEqual([1, 2])
  })

  it('at start it sends what was left in the queue from last time', async () => {
    const first = setup(async () => ({ kind: 'retry' }))
    await first.engine.enqueue(check(ID_A))
    await vi.advanceTimersByTimeAsync(0)
    first.engine.stop()

    // App opened again: same device queue, new engine
    const sendSpy = vi.fn(async () => done(ID_A))
    const engine = createSyncEngine(
      USER,
      first.memory.store,
      {},
      { send: sendSpy, exclusive: (task) => task() },
    )
    await engine.start()
    expect(sendSpy).toHaveBeenCalledWith(check(ID_A), 1)
    expect(first.memory.queue()).toEqual([])
    engine.stop()
  })

  it('reports queue records that could not be read', async () => {
    const { engine, memory, discarded } = setup(async () => done(ID_A))
    memory.store.readQueue.mockResolvedValueOnce({ queue: [], unreadable: 2 })
    await engine.start()
    expect(discarded).toEqual([{ reason: 'unreadable', count: 2 }])
    engine.stop()
  })

  it('a device storage error is retried like a failed send', async () => {
    const { engine, memory, sendSpy } = setup(async () => done(ID_A))
    memory.store.readQueue.mockRejectedValueOnce(new Error('storage'))
    await engine.enqueue(check(ID_A))
    await vi.advanceTimersByTimeAsync(0)
    expect(engine.status().retrying).toBe(true)

    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]!)
    expect(sendSpy).toHaveBeenCalledOnce()
    expect(memory.queue()).toEqual([])
  })

  it('sends only while holding the lock shared by the open tabs', async () => {
    const memory = memoryStore()
    const exclusive = vi.fn((task: () => Promise<void>) => task())
    const engine = createSyncEngine(
      USER,
      memory.store,
      {},
      { send: async () => done(ID_A), exclusive },
    )
    await engine.enqueue(check(ID_A))
    await vi.runAllTimersAsync()
    expect(exclusive).toHaveBeenCalled()
    expect(memory.queue()).toEqual([])
  })
})

describe('sync engine: stop and start again', () => {
  it('works again after a stop (React may do this with the same engine)', async () => {
    const memory = memoryStore()
    const send = vi.fn(async () => done(ID_A))
    const engine = createSyncEngine(
      USER,
      memory.store,
      {},
      { send, exclusive: (task) => task() },
    )
    await engine.start()
    engine.stop()
    await engine.start()
    await engine.enqueue(check(ID_A))
    await vi.runAllTimersAsync()
    expect(send).toHaveBeenCalledOnce()
    engine.stop()
  })
})
