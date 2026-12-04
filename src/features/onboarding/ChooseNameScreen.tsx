import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { Page } from '@/components/Page.tsx'
import { TextField } from '@/components/TextField.tsx'
import { authRepo } from '@/data/authRepo.ts'
import { profileRepo } from '@/data/profileRepo.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { displayNameSchema } from '@/lib/validation/forms.ts'

export function ChooseNameScreen({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('')
  const [error, setError] = useState<string>()
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const parsed = displayNameSchema.safeParse(name)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message)
      return
    }
    setError(undefined)
    setBusy(true)
    try {
      await profileRepo.updateMine({ displayName: parsed.data })
      onDone()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <Page title="Come ti chiami?">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <TextField
          label="Nome"
          autoComplete="given-name"
          hint="Lo vedrà chi vive con te."
          value={name}
          onChange={setName}
          error={error}
        />
        {failure && <Notice kind="error">{failure}</Notice>}
        <Button type="submit" busy={busy}>
          Continua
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
