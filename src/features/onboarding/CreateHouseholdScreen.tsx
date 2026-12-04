import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { Page } from '@/components/Page.tsx'
import { TextField } from '@/components/TextField.tsx'
import { authRepo } from '@/data/authRepo.ts'
import { householdRepo } from '@/data/householdRepo.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { householdNameSchema } from '@/lib/validation/forms.ts'

export function CreateHouseholdScreen({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('')
  const [error, setError] = useState<string>()
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const parsed = householdNameSchema.safeParse(name)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message)
      return
    }
    setError(undefined)
    setBusy(true)
    try {
      await householdRepo.create(parsed.data)
      onDone()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <Page title="Crea la tua casa">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <p className="text-sm text-slate-600">
          Dopo potrai invitare chi vive con te. Se invece hai ricevuto un codice
          invito, esci e usa "Ho un codice invito" con un nuovo account.
        </p>
        <TextField
          label="Nome della casa"
          placeholder="Casa"
          value={name}
          onChange={setName}
          error={error}
        />
        {failure && <Notice kind="error">{failure}</Notice>}
        <Button type="submit" busy={busy}>
          Crea la casa
        </Button>
        <Button
          variant="link"
          onClick={() => void authRepo.signOut()}
          className="self-start"
        >
          Esci
        </Button>
      </form>
    </Page>
  )
}
