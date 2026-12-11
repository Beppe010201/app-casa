import { describe, expect, it } from 'vitest'
import type {
  PendingOperation,
  QueuedOperation,
} from '@/data/sync/operations.ts'
import type { Discarded } from '@/data/sync/syncEngine.ts'
import { discardMessages, queueMessage } from './syncMessages.ts'
import { HOUSE, LIST_ID, T } from './shopping/testing/fixtures.ts'

const check: PendingOperation = {
  kind: 'item.check',
  id: 'i1',
  listId: LIST_ID,
  checked: true,
}

const queued = (count: number): QueuedOperation[] =>
  Array.from({ length: count }, (_, index) => ({
    seq: index + 1,
    operation: check,
    queuedAt: T,
    attempts: 0,
  }))

const sync = (count: number, retrying = false) => ({
  pending: queued(count),
  sending: false,
  retrying,
})

const added = (listName: string): Discarded => ({
  reason: 'list_deleted',
  operation: {
    kind: 'item.add',
    item: {
      id: 'n1',
      householdId: HOUSE,
      listId: LIST_ID,
      name: 'Uova',
      quantity: null,
      unit: null,
      categoryId: null,
      note: null,
    },
    listName,
  },
})

describe('queueMessage', () => {
  it('says nothing with an empty queue', () => {
    expect(queueMessage(sync(0), false)).toBeNull()
  })

  it('without a connection: saved on the phone, they leave by themselves', () => {
    expect(queueMessage(sync(1), false)).toBe(
      'Senza connessione: 1 modifica salvata sul telefono, partirà da sola.',
    )
    expect(queueMessage(sync(3), false)).toBe(
      'Senza connessione: 3 modifiche salvate sul telefono, partiranno da sole.',
    )
  })

  it('with a connection: sending, or waiting for the next attempt', () => {
    expect(queueMessage(sync(2), true)).toBe('Invio di 2 modifiche…')
    expect(queueMessage(sync(1, true), true)).toBe(
      '1 modifica in attesa di invio: riprovo da solo.',
    )
  })
})

describe('discardMessages', () => {
  it('groups the items of a deleted list by list name', () => {
    expect(
      discardMessages([added('Spesa'), added('Spesa'), added('Brico')]),
    ).toEqual([
      'La lista “Spesa” era stata eliminata: 2 voci non salvate.',
      'La lista “Brico” era stata eliminata: 1 voce non salvata.',
    ])
  })

  it('changes to deleted items or lists stay silent (deletion wins)', () => {
    expect(discardMessages([{ reason: 'gone', operation: check }])).toEqual([])
  })

  it('refused, failed and unreadable changes', () => {
    expect(
      discardMessages([
        { reason: 'refused', operation: check },
        { reason: 'failed', operation: check },
        { reason: 'failed', operation: check },
        { reason: 'unreadable', count: 1 },
      ]),
    ).toEqual([
      'Una modifica non è stata accettata dal server ed è stata annullata.',
      '2 modifiche non sono state salvate per un errore inatteso.',
      'Una modifica salvata da una versione precedente dell’app non è stata inviata.',
    ])
  })
})
