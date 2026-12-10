// The send loop of the queue (like a PLC communication block with a send
// buffer): changes go first into the queue on the device, then to the server
// one at a time, in order. If the connection is missing, the loop stops at
// that change and tries again later, with growing waits; nothing is lost and
// nothing overtakes it.
//
// It starts again by itself when the connection comes back ("online"), when
// the app comes back to the foreground, and when the caller asks (start,
// realtime reconnected). Only one tab at a time sends (Web Locks), so two
// open tabs never send the same change together.

import type { LocalStore } from '../local/localStore.ts'
import type { ShoppingChange } from '../shoppingRealtime.ts'
import type { PendingOperation, QueuedOperation } from './operations.ts'
import {
  sendOperation,
  type DiscardReason,
  type SendOutcome,
} from './sendOperation.ts'

/** Waits between failed attempts: 2 s, 5 s, 15 s, 30 s, then every minute. */
export const RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 30_000, 60_000]

export interface SyncStatus {
  /** Changes not yet on the server, in order. */
  pending: readonly QueuedOperation[]
  /** A send is in progress. */
  sending: boolean
  /** The last attempt failed: another one is planned. */
  retrying: boolean
}

export type Discarded =
  | { reason: DiscardReason; operation: PendingOperation }
  /** Queue records of another app version, removed without sending. */
  | { reason: 'unreadable'; count: number }

export interface SyncHandlers {
  /** The server's answer to a sent change: apply it to the screen. */
  onSynced?: (change: ShoppingChange) => void
  onDiscarded?: (discarded: Discarded) => void
  onStatus?: (status: SyncStatus) => void
}

type QueueStore = Pick<
  LocalStore,
  'enqueue' | 'readQueue' | 'finish' | 'countAttempt'
>

export interface SyncDeps {
  send?: (operation: PendingOperation, attempts: number) => Promise<SendOutcome>
  now?: () => Date
  /** Runs the function while no other tab is sending. */
  exclusive?: (task: () => Promise<void>) => Promise<void>
}

function webLock(name: string) {
  return (task: () => Promise<void>): Promise<void> => {
    const locks = (globalThis.navigator as Navigator | undefined)?.locks
    return typeof locks?.request === 'function'
      ? locks.request(name, task)
      : task()
  }
}

export function createSyncEngine(
  userId: string,
  store: QueueStore,
  handlers: SyncHandlers,
  deps: SyncDeps = {},
) {
  const send = deps.send ?? sendOperation
  const now = deps.now ?? (() => new Date())
  const exclusive = deps.exclusive ?? webLock(`casa-sync-${userId}`)

  let status: SyncStatus = { pending: [], sending: false, retrying: false }
  let running: Promise<void> | null = null
  let again = false
  let failures = 0
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let stopped = false

  function publish(changes: Partial<SyncStatus>) {
    status = { ...status, ...changes }
    handlers.onStatus?.(status)
  }

  function scheduleRetry() {
    const delay =
      RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length - 1)]
    failures += 1
    clearTimeout(retryTimer)
    retryTimer = setTimeout(() => {
      retryTimer = undefined
      void flush()
    }, delay)
    publish({ retrying: true })
  }

  /** Sends the queue in order; false if it stopped at a change to retry. */
  async function drain(): Promise<boolean> {
    const { queue, unreadable } = await store.readQueue()
    if (unreadable > 0) {
      handlers.onDiscarded?.({ reason: 'unreadable', count: unreadable })
    }
    publish({ pending: queue })

    for (const entry of queue) {
      if (stopped) return true
      const outcome = await send(entry.operation, entry.attempts)
      if (outcome.kind === 'retry') {
        await store.countAttempt(entry.seq)
        return false
      }
      await store.finish(
        entry.seq,
        outcome.kind === 'done' ? outcome.change : null,
      )
      failures = 0
      publish({
        pending: status.pending.filter((other) => other.seq !== entry.seq),
        retrying: false,
      })
      if (outcome.kind === 'done' && outcome.change) {
        handlers.onSynced?.(outcome.change)
      } else if (outcome.kind === 'discard') {
        handlers.onDiscarded?.({
          reason: outcome.reason,
          operation: entry.operation,
        })
      }
    }
    return true
  }

  /** Sends what is in the queue now (one loop at a time). */
  function flush(): Promise<void> {
    if (stopped) return Promise.resolve()
    if (running) {
      again = true
      return running
    }
    clearTimeout(retryTimer)
    retryTimer = undefined
    publish({ sending: true })
    running = exclusive(async () => {
      let complete = true
      do {
        again = false
        try {
          complete = await drain()
        } catch {
          // The device storage failed: same as a failed send
          complete = false
        }
      } while (complete && again && !stopped)
      if (!complete && !stopped) scheduleRetry()
      if (complete) publish({ retrying: false })
    }).finally(() => {
      running = null
      publish({ sending: false })
    })
    return running
  }

  /** Puts a change in the queue (at once on screen) and starts sending. */
  async function enqueue(operation: PendingOperation): Promise<void> {
    const entry = await store.enqueue(operation, now().toISOString())
    publish({ pending: [...status.pending, entry] })
    void flush()
  }

  /** Connection back or app in the foreground: try at once. */
  function retryNow() {
    failures = 0
    void flush()
  }

  function onVisibility() {
    if (globalThis.document?.visibilityState === 'visible') retryNow()
  }

  /** Starts listening and sends what was left in the queue. */
  function start(): Promise<void> {
    // Also after a stop: React may stop and start the same engine again
    stopped = false
    globalThis.addEventListener?.('online', retryNow)
    globalThis.document?.addEventListener('visibilitychange', onVisibility)
    return flush()
  }

  function stop() {
    stopped = true
    clearTimeout(retryTimer)
    globalThis.removeEventListener?.('online', retryNow)
    globalThis.document?.removeEventListener('visibilitychange', onVisibility)
  }

  return {
    start,
    stop,
    enqueue,
    flush: retryNow,
    status: () => status,
  }
}

export type SyncEngine = ReturnType<typeof createSyncEngine>
