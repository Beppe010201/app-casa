import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import type { ShoppingState } from './shoppingState.ts'

/** Read errors (with "Riprova") and realtime paused, above the shopping pages. */
export function ShoppingStatus({
  state,
  reload,
}: {
  state: ShoppingState
  reload: () => void
}) {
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
      {state.realtime === 'offline' && (
        <p role="status" className="text-sm text-amber-800">
          Aggiornamenti in tempo reale sospesi: riprovo da solo.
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
