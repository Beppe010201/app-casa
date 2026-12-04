import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import { authRepo } from '@/data/authRepo.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { PASSWORD_MIN_LENGTH } from '@/lib/inviteRules.ts'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import { changePasswordSchema } from '@/lib/validation/forms.ts'

const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' }

export function ChangePasswordForm() {
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [outcome, setOutcome] = useState<{
    kind: 'error' | 'success'
    text: string
  }>()
  const [busy, setBusy] = useState(false)

  const field = (name: keyof typeof EMPTY) => ({
    value: form[name],
    onChange: (value: string) => setForm((old) => ({ ...old, [name]: value })),
    error: errors[name],
  })

  async function submit(event: FormEvent) {
    event.preventDefault()
    setOutcome(undefined)
    const parsed = changePasswordSchema.safeParse(form)
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setBusy(true)
    try {
      await authRepo.changePassword(
        parsed.data.currentPassword,
        parsed.data.newPassword,
      )
      setForm(EMPTY)
      setOutcome({ kind: 'success', text: 'Password cambiata.' })
    } catch (error) {
      setOutcome({ kind: 'error', text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <h2 className="font-medium">Cambia password</h2>
      <TextField
        label="Password attuale"
        type="password"
        autoComplete="current-password"
        {...field('currentPassword')}
      />
      <TextField
        label="Nuova password"
        type="password"
        autoComplete="new-password"
        hint={`Almeno ${PASSWORD_MIN_LENGTH} caratteri. Meglio una frase lunga.`}
        {...field('newPassword')}
      />
      <TextField
        label="Ripeti la nuova password"
        type="password"
        autoComplete="new-password"
        {...field('confirmPassword')}
      />
      {outcome && <Notice kind={outcome.kind}>{outcome.text}</Notice>}
      <Button type="submit" busy={busy} className="self-start">
        Cambia password
      </Button>
    </form>
  )
}
