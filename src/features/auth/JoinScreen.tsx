import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { Page } from '@/components/Page.tsx'
import { PasswordField } from '@/components/PasswordField.tsx'
import { TextField } from '@/components/TextField.tsx'
import { authRepo } from '@/data/authRepo.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { PASSWORD_MIN_LENGTH } from '@/lib/inviteRules.ts'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import { redeemInviteSchema } from '@/lib/validation/forms.ts'

const EMPTY = {
  code: '',
  displayName: '',
  email: '',
  password: '',
  confirmPassword: '',
}

/** Creates the account of an invited person and enters the house. */
export function JoinScreen({ onBack }: { onBack: () => void }) {
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)

  const field = (name: keyof typeof EMPTY) => ({
    value: form[name],
    onChange: (value: string) => setForm((old) => ({ ...old, [name]: value })),
    error: errors[name],
  })

  async function submit(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const parsed = redeemInviteSchema.safeParse(form)
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setBusy(true)
    try {
      const { code, displayName, email, password } = parsed.data
      // On success the app signs in and moves on by itself
      await authRepo.redeemInvite({ code, displayName, email, password })
    } catch (error) {
      setFailure(errorMessage(error))
      setBusy(false)
    }
  }

  return (
    <Page title="Unisciti con un codice">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <TextField
          label="Codice invito"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="ABCD-EFGH-JKLM"
          hint="Te lo dà chi ti invita. Vale 48 ore e si usa una volta sola."
          {...field('code')}
        />
        <TextField
          label="Il tuo nome"
          autoComplete="given-name"
          {...field('displayName')}
        />
        <TextField
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="username"
          {...field('email')}
        />
        <PasswordField
          label="Password"
          autoComplete="new-password"
          hint={`Almeno ${PASSWORD_MIN_LENGTH} caratteri. Meglio una frase lunga.`}
          {...field('password')}
        />
        <PasswordField
          label="Ripeti la password"
          autoComplete="new-password"
          {...field('confirmPassword')}
        />
        {failure && <Notice kind="error">{failure}</Notice>}
        <Button type="submit" busy={busy}>
          Crea l'account ed entra
        </Button>
        <Button variant="link" onClick={onBack} className="self-start">
          Ho già un account
        </Button>
      </form>
    </Page>
  )
}
