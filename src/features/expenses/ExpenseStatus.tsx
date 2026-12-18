import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { useOnline } from '@/lib/useOnline.ts'
import type { ExpenseState } from './expensesState.ts'

/**
 * Above the expense pages: read errors (with "Riprova"), realtime paused,
 * no connection (the expenses can be read, not changed).
 */
export function ExpenseStatus({
  state,
  reload,
}: {
  state: ExpenseState
  reload: () => void
}) {
  const online = useOnline()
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
      {state.realtime === 'offline' && online && (
        <p role="status" className="text-sm text-amber-800">
          Aggiornamenti in tempo reale sospesi: riprovo da solo.
        </p>
      )}
      {!online && (
        <p role="status" className="text-sm text-amber-800">
          Senza connessione: vedi la copia salvata sul telefono. Per scrivere o
          modificare le spese serve la connessione.
        </p>
      )}
    </>
  )
}

/** "Caricamento…" until the first read (not when the read failed). */
export function ExpenseLoading({ state }: { state: ExpenseState }) {
  return state.loadError ? null : (
    <p role="status" className="text-slate-500">
      Caricamento…
    </p>
  )
}
