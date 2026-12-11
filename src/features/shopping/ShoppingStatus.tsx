import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import type { Discarded, SyncStatus } from '@/data/sync/syncEngine.ts'
import { useOnline } from '@/lib/useOnline.ts'
import type { ShoppingState } from './shoppingState.ts'
import { discardMessages, queueMessage } from '@/features/syncMessages.ts'

interface ShoppingStatusProps {
  state: ShoppingState
  reload: () => void
  sync: SyncStatus
  discarded: readonly Discarded[]
  onDismissDiscarded: () => void
}

/**
 * Above the shopping pages: read errors (with "Riprova"), realtime paused,
 * changes waiting in the queue, changes the server could not take.
 */
export function ShoppingStatus({
  state,
  reload,
  sync,
  discarded,
  onDismissDiscarded,
}: ShoppingStatusProps) {
  const online = useOnline()
  const queue = queueMessage(sync, online)
  const lost = discardMessages(discarded)
  return (
    <>
      {state.loadError && (
        <div className="flex flex-col gap-2">
          <Notice kind="error">{state.loadError}</Notice>
          <Button variant="secondary" className="self-start" onClick={reload}>
            Riprova
          </Button>
        </div>
      )}
      {lost.length > 0 && (
        <div className="flex flex-col gap-2">
          {lost.map((message) => (
            <Notice key={message} kind="error">
              {message}
            </Notice>
          ))}
          <Button
            variant="secondary"
            className="self-start"
            onClick={onDismissDiscarded}
          >
            Ok
          </Button>
        </div>
      )}
      {queue && (
        <p role="status" className="text-sm text-amber-800">
          {queue}
        </p>
      )}
      {state.realtime === 'offline' && online && (
        <p role="status" className="text-sm text-amber-800">
          Aggiornamenti in tempo reale sospesi: riprovo da solo.
        </p>
      )}
      {!online && !queue && (
        <p role="status" className="text-sm text-amber-800">
          Senza connessione: vedi la copia salvata sul telefono. Le modifiche
          alle liste partiranno da sole.
        </p>
      )}
    </>
  )
}

/** "Caricamento…" until the first read (not when the read failed). */
export function ShoppingLoading({ state }: { state: ShoppingState }) {
  return state.loadError ? null : (
    <p role="status" className="text-slate-500">
      Caricamento…
    </p>
  )
}
