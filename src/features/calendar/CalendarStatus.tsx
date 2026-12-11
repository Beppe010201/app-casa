import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import type { Discarded, SyncStatus } from '@/data/sync/syncEngine.ts'
import { discardMessages, queueMessage } from '@/features/syncMessages.ts'
import { useOnline } from '@/lib/useOnline.ts'
import type { CalendarState } from './calendarState.ts'

interface CalendarStatusProps {
  state: CalendarState
  reload: () => void
  sync: SyncStatus
  discarded: readonly Discarded[]
  onDismissDiscarded: () => void
}

/**
 * Above the calendar pages: read errors (with "Riprova"), realtime paused,
 * changes waiting in the queue, changes the server could not take.
 */
export function CalendarStatus({
  state,
  reload,
  sync,
  discarded,
  onDismissDiscarded,
}: CalendarStatusProps) {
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
          Senza connessione: vedi la copia salvata sul telefono. Puoi segnare
          gli eventi come fatti; per il resto serve la connessione.
        </p>
      )}
    </>
  )
}

/** "Caricamento…" until the first read (not when the read failed). */
export function CalendarLoading({ state }: { state: CalendarState }) {
  return state.loadError ? null : (
    <p role="status" className="text-slate-500">
      Caricamento…
    </p>
  )
}
