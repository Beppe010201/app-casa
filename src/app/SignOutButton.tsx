import { useState } from 'react'
import { Button } from '@/components/Button.tsx'
import { LogoutIcon } from '@/components/icons.tsx'
import { authRepo } from '@/data/authRepo.ts'
import { localStore } from '@/data/local/localStore.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { useOnline } from '@/lib/useOnline.ts'

interface SignOutButtonProps {
  userId: string
  /** menu: compact, with icon (side menu); button: a normal button. */
  look: 'menu' | 'button'
}

type Step =
  | { kind: 'idle' }
  | { kind: 'confirm'; pending: number }
  | { kind: 'message'; text: string }

const lost = (count: number) =>
  count === 1
    ? 'C’è 1 modifica alle liste non ancora inviata: uscendo si perde.'
    : `Ci sono ${count} modifiche alle liste non ancora inviate: uscendo si perdono.`

/**
 * "Esci". Signing out deletes the copy on the device, queue included: if
 * changes are still waiting, it asks first. Without a connection signing out
 * cannot finish, so it says so.
 */
export function SignOutButton({ userId, look }: SignOutButtonProps) {
  const online = useOnline()
  const [step, setStep] = useState<Step>({ kind: 'idle' })
  const [busy, setBusy] = useState(false)

  async function signOut() {
    setBusy(true)
    try {
      await authRepo.signOut()
    } catch (caught) {
      setStep({ kind: 'message', text: errorMessage(caught) })
      setBusy(false)
    }
  }

  async function request() {
    if (!online) {
      setStep({ kind: 'message', text: 'Per uscire serve la connessione.' })
      return
    }
    const pending = await localStore
      .forUser(userId)
      .queueSize()
      .catch(() => 0)
    if (pending > 0) setStep({ kind: 'confirm', pending })
    else await signOut()
  }

  return (
    // In the menu: the button stays in the row, messages go on a new line
    <div className={look === 'menu' ? 'contents' : 'flex flex-col gap-2'}>
      {look === 'menu' ? (
        <button
          type="button"
          onClick={() => void request()}
          disabled={busy}
          className="-mr-2 flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none disabled:opacity-60"
        >
          <LogoutIcon />
          Esci
        </button>
      ) : (
        <Button
          variant="danger"
          busy={busy}
          onClick={() => void request()}
          className="self-start"
        >
          Esci
        </Button>
      )}
      {step.kind === 'message' && (
        <p role="alert" className="basis-full text-sm text-red-800">
          {step.text}
        </p>
      )}
      {step.kind === 'confirm' && (
        <div
          role="group"
          aria-label="Conferma: esci"
          className="flex basis-full flex-col gap-3 rounded-lg bg-amber-50 p-3 ring-1 ring-amber-200"
        >
          <p className="text-sm text-amber-950">
            {lost(step.pending)} Restando nell’app partiranno da sole appena c’è
            la connessione.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" busy={busy} onClick={() => void signOut()}>
              Esci lo stesso
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setStep({ kind: 'idle' })}
            >
              Resta
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
