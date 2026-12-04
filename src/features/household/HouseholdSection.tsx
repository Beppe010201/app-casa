import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import { householdRepo } from '@/data/householdRepo.ts'
import type { HouseholdWithMembers } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { householdNameSchema } from '@/lib/validation/forms.ts'

const ROLE_LABELS = { owner: 'Gestisce la casa', member: 'Membro' } as const

interface HouseholdSectionProps {
  data: HouseholdWithMembers
  myUserId: string
  canEdit: boolean
  onChanged: () => void
}

export function HouseholdSection({
  data,
  myUserId,
  canEdit,
  onChanged,
}: HouseholdSectionProps) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(data.household.name)
  const [error, setError] = useState<string>()
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function rename(event: FormEvent) {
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
      await householdRepo.rename(data.household.id, parsed.data)
      setEditing(false)
      onChanged()
    } catch (caught) {
      setFailure(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {editing ? (
        <form onSubmit={rename} noValidate className="flex flex-col gap-3">
          <TextField
            label="Nome della casa"
            value={name}
            onChange={setName}
            error={error}
          />
          {failure && <Notice kind="error">{failure}</Notice>}
          <div className="flex gap-2">
            <Button type="submit" busy={busy}>
              Salva
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setEditing(false)
                setName(data.household.name)
                setError(undefined)
                setFailure(undefined)
              }}
            >
              Annulla
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <p className="text-xl font-medium">{data.household.name}</p>
          {canEdit && (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Rinomina
            </Button>
          )}
        </div>
      )}

      <div>
        <h2 className="mb-2 font-medium">Chi vive qui</h2>
        <ul className="flex flex-col gap-2">
          {data.members.map((member) => (
            <li
              key={member.userId}
              className="flex justify-between rounded-lg bg-slate-50 px-3 py-2"
            >
              <span>
                {member.displayName ?? 'Senza nome'}
                {member.userId === myUserId && ' (tu)'}
              </span>
              <span className="text-sm text-slate-500">
                {ROLE_LABELS[member.role]}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
