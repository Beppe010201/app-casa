import { useMemo, useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import { authRepo } from '@/data/authRepo.ts'
import { profileRepo } from '@/data/profileRepo.ts'
import type { Profile } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { timeZoneOptions } from '@/lib/format.ts'
import { displayNameSchema } from '@/lib/validation/forms.ts'
import { ChangePasswordForm } from './ChangePasswordForm.tsx'

interface ProfileSectionProps {
  profile: Profile
  email: string
  onChanged: () => void
}

export function ProfileSection({
  profile,
  email,
  onChanged,
}: ProfileSectionProps) {
  const [name, setName] = useState(profile.displayName ?? '')
  const [timezone, setTimezone] = useState(profile.timezone)
  const [error, setError] = useState<string>()
  const [outcome, setOutcome] = useState<{
    kind: 'error' | 'success'
    text: string
  }>()
  const [busy, setBusy] = useState(false)
  const zones = useMemo(
    () => timeZoneOptions(profile.timezone),
    [profile.timezone],
  )

  async function save(event: FormEvent) {
    event.preventDefault()
    setOutcome(undefined)
    const parsed = displayNameSchema.safeParse(name)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message)
      return
    }
    setError(undefined)
    setBusy(true)
    try {
      await profileRepo.updateMine({ displayName: parsed.data, timezone })
      setOutcome({ kind: 'success', text: 'Profilo salvato.' })
      onChanged()
    } catch (caught) {
      setOutcome({ kind: 'error', text: errorMessage(caught) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <form onSubmit={save} noValidate className="flex flex-col gap-3">
        <p className="text-sm text-slate-600">Accesso con: {email}</p>
        <TextField
          label="Nome"
          autoComplete="given-name"
          value={name}
          onChange={setName}
          error={error}
        />
        <div className="flex flex-col gap-1">
          <label htmlFor="profile-timezone" className="text-sm font-medium">
            Fuso orario
          </label>
          <select
            id="profile-timezone"
            value={timezone}
            onChange={(event) => setTimezone(event.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-base"
          >
            {zones.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>
        </div>
        {outcome && <Notice kind={outcome.kind}>{outcome.text}</Notice>}
        <Button type="submit" busy={busy} className="self-start">
          Salva profilo
        </Button>
      </form>

      <ChangePasswordForm />

      <Button
        variant="danger"
        onClick={() => void authRepo.signOut()}
        className="self-start"
      >
        Esci
      </Button>
    </div>
  )
}
