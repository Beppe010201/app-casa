// Texts about the queue of changes (pure functions, tested).

import type { Discarded, SyncStatus } from '@/data/sync/syncEngine.ts'

const changes = (count: number) =>
  count === 1 ? '1 modifica' : `${count} modifiche`

/** The line about changes not yet on the server, or null if there are none. */
export function queueMessage(sync: SyncStatus, online: boolean): string | null {
  const count = sync.pending.length
  if (count === 0) return null
  if (!online) {
    const saved =
      count === 1 ? '1 modifica salvata' : `${count} modifiche salvate`
    const leave = count === 1 ? 'partirà da sola' : 'partiranno da sole'
    return `Senza connessione: ${saved} sul telefono, ${leave}.`
  }
  if (sync.retrying) {
    return `${changes(count)} in attesa di invio: riprovo da solo.`
  }
  return `Invio di ${changes(count)}…`
}

/**
 * Notices for changes the server could not take, grouped. Changes to items
 * or lists deleted meanwhile are dropped silently (deletion wins).
 */
export function discardMessages(discarded: readonly Discarded[]): string[] {
  const byList = new Map<string, number>()
  let refused = 0
  let failed = 0
  let unreadable = 0
  for (const entry of discarded) {
    switch (entry.reason) {
      case 'list_deleted': {
        const name =
          entry.operation.kind === 'item.add' ? entry.operation.listName : ''
        byList.set(name, (byList.get(name) ?? 0) + 1)
        break
      }
      case 'refused':
        refused += 1
        break
      case 'failed':
        failed += 1
        break
      case 'unreadable':
        unreadable += entry.count
        break
      case 'gone':
        break
    }
  }

  const messages: string[] = []
  for (const [name, count] of byList) {
    const items =
      count === 1 ? '1 voce non salvata' : `${count} voci non salvate`
    messages.push(`La lista “${name}” era stata eliminata: ${items}.`)
  }
  if (refused > 0) {
    messages.push(
      refused === 1
        ? 'Una modifica non è stata accettata dal server ed è stata annullata.'
        : `${refused} modifiche non sono state accettate dal server e sono state annullate.`,
    )
  }
  if (failed > 0) {
    messages.push(
      failed === 1
        ? 'Una modifica non è stata salvata per un errore inatteso.'
        : `${failed} modifiche non sono state salvate per un errore inatteso.`,
    )
  }
  if (unreadable > 0) {
    messages.push(
      unreadable === 1
        ? 'Una modifica salvata da una versione precedente dell’app non è stata inviata.'
        : `${unreadable} modifiche salvate da una versione precedente dell’app non sono state inviate.`,
    )
  }
  return messages
}
