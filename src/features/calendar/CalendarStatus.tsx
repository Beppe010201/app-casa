import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { useOnline } from '@/lib/useOnline.ts'
import type { CalendarState } from './calendarState.ts'

interface CalendarStatusProps {
  state: CalendarState
  reload: () => void
}

/** Above the calendar pages: read errors (with "Riprova"), realtime paused. */
export function CalendarStatus({ state, reload }: CalendarStatusProps) {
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
