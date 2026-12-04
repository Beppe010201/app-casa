import { useEffect, useState } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { invitesRepo } from '@/data/invitesRepo.ts'
import type { NewInvite, OpenInvite } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { formatDateTime } from '@/lib/format.ts'

/** Create, show once and revoke the invite code (owners only). */
export function InviteSection({ timeZone }: { timeZone: string }) {
  // undefined while loading, null when there is no open invite
  const [open, setOpen] = useState<OpenInvite | null>()
  // The plain code lives only in this component's memory, never stored
  const [fresh, setFresh] = useState<NewInvite>()
  const [failure, setFailure] = useState<string>()
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    invitesRepo.getOpen().then(
      (invite) => {
        if (!cancelled) setOpen(invite)
      },
      (error: unknown) => {
        if (!cancelled) setFailure(errorMessage(error))
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  async function run(action: () => Promise<void>) {
    setFailure(undefined)
    setBusy(true)
    try {
      await action()
    } catch (error) {
      setFailure(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const create = () =>
    run(async () => {
      const invite = await invitesRepo.create()
      setFresh(invite)
      setOpen({ id: invite.id, expiresAt: invite.expiresAt })
      setCopied(false)
    })

  const revoke = (id: string) =>
    run(async () => {
      await invitesRepo.revoke(id)
      setOpen(null)
      setFresh(undefined)
    })

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
    } catch {
      setFailure('Copia non riuscita: scrivi il codice a mano.')
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-slate-600">
        Il codice permette a una persona di creare il suo account ed entrare in
        questa casa con i tuoi stessi diritti. Vale 48 ore e si usa una volta
        sola. Daglielo di persona o con un messaggio privato.
      </p>

      {fresh && (
        <div className="flex flex-col items-center gap-3 rounded-xl bg-teal-50 p-4 ring-1 ring-teal-200">
          <p className="font-mono text-3xl font-semibold tracking-widest">
            {fresh.code}
          </p>
          <Button variant="secondary" onClick={() => void copy(fresh.code)}>
            {copied ? 'Copiato ✓' : 'Copia'}
          </Button>
          <p className="text-center text-sm text-teal-900">
            Annotalo ora: non sarà più visibile dopo aver lasciato questa
            pagina.
          </p>
        </div>
      )}

      {open && (
        <p className="text-sm">
          Invito attivo fino a {formatDateTime(open.expiresAt, timeZone)}.
        </p>
      )}
      {open === null && !fresh && (
        <p className="text-sm">Nessun invito attivo.</p>
      )}

      {failure && <Notice kind="error">{failure}</Notice>}

      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => void create()}
          busy={busy}
          disabled={open === undefined && !failure}
        >
          {open ? 'Genera un nuovo codice' : 'Genera codice'}
        </Button>
        {open && (
          <Button
            variant="danger"
            onClick={() => void revoke(open.id)}
            disabled={busy}
          >
            Revoca invito
          </Button>
        )}
      </div>
      {open && (
        <p className="text-xs text-slate-500">
          Un nuovo codice annulla quello attuale.
        </p>
      )}
    </div>
  )
}
