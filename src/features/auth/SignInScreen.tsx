import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { Page } from '@/components/Page.tsx'
import { PasswordField } from '@/components/PasswordField.tsx'
import { TextField } from '@/components/TextField.tsx'
import { authRepo } from '@/data/authRepo.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { BackendStatus } from '@/features/health/BackendStatus.tsx'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import { signInSchema } from '@/lib/validation/forms.ts'

export function SignInScreen({ onJoin }: { onJoin: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const parsed = signInSchema.safeParse({ email, password })
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setBusy(true)
    try {
      // On success the app moves on by itself (session change)
      await authRepo.signIn(parsed.data.email, parsed.data.password)
    } catch (error) {
      setFailure(errorMessage(error))
      setBusy(false)
    }
  }

  return (
    <Page
      title="Accedi"
      footer={
        <footer className="text-sm">
          <BackendStatus />
        </footer>
      }
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <TextField
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="username"
          value={email}
          onChange={setEmail}
          error={errors.email}
        />
        <PasswordField
          label="Password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          error={errors.password}
        />
        {failure && <Notice kind="error">{failure}</Notice>}
        <Button type="submit" busy={busy}>
          Entra
        </Button>
        <Button variant="link" onClick={onJoin} className="self-start">
          Ho un codice invito
        </Button>
      </form>
    </Page>
  )
}
