import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import { navigate } from '@/app/useRoute.ts'
import type { ShoppingChange } from '@/data/shoppingRealtime.ts'
import type { ShoppingCategory } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { listNameSchema } from '@/lib/validation/shoppingForms.ts'
import { createListFromTemplate } from './listFromTemplate.ts'
import type { ReadableTemplate } from './useListTemplates.ts'

interface FromTemplateFormProps {
  householdId: string
  template: ReadableTemplate
  categories: readonly ShoppingCategory[]
  apply: (change: ShoppingChange) => void
  onCancel?: () => void
}

/** The name of the new list (the template's, by default), then the list opens. */
export function FromTemplateForm({
  householdId,
  template,
  categories,
  apply,
  onCancel,
}: FromTemplateFormProps) {
  const [name, setName] = useState(template.name)
  const [error, setError] = useState<string>()
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function create(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const parsed = listNameSchema.safeParse(name)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message)
      return
    }
    setError(undefined)
    setBusy(true)
    try {
      const list = await createListFromTemplate({
        householdId,
        name: parsed.data,
        templateId: template.id,
        content: template.content,
        categories,
      })
      apply({ table: 'lists', kind: 'upsert', row: list })
      navigate({ name: 'list', listId: list.id })
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={create}
      noValidate
      aria-label={`Nuova lista dal modello ${template.name}`}
      className="flex flex-col gap-3"
    >
      <TextField
        label="Nome della nuova lista"
        value={name}
        onChange={setName}
        error={error}
        autoComplete="off"
      />
      {failure && <Notice kind="error">{failure}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy}>
          Crea lista dal modello
        </Button>
        {onCancel && (
          <Button variant="secondary" disabled={busy} onClick={onCancel}>
            Annulla
          </Button>
        )}
      </div>
    </form>
  )
}
