import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import type { TemplateOf } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import { templateFormSchema } from '@/lib/validation/shoppingForms.ts'
import { useTemplates, type TemplateRepo } from './useTemplates.ts'

interface TemplateActionsProps<P> {
  repo: TemplateRepo<P>
  householdId: string
  /** The template the event or calendar was made from or saved as, if any. */
  originId: string | null
  defaultName: string
  /** The content, computed when saving. */
  content: () => P
  /** What the template keeps, e.g. "Il modello ricorda … senza le spunte." */
  keeps: string
  /** The question before "Aggiorna il modello". */
  updateQuestion: (templateName: string) => string
  /** Links the source to a new template ("Aggiorna" then works at once). */
  link: (template: TemplateOf<P>) => Promise<void>
}

/**
 * "Salva come modello" and, when the source is linked to a template that
 * still exists, "Aggiorna il modello" (asks first).
 */
export function TemplateActions<P>({
  repo,
  householdId,
  originId,
  defaultName,
  content,
  keeps,
  updateQuestion,
  link,
}: TemplateActionsProps<P>) {
  const { templates, loadError, reload, put } = useTemplates(repo, householdId)
  const [mode, setMode] = useState<'save' | 'update'>()
  const [done, setDone] = useState<string>()
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)

  if (loadError) {
    return (
      <div className="flex flex-col gap-2">
        <Notice kind="error">{`Modelli non caricati. ${loadError}`}</Notice>
        <Button variant="link" className="self-start" onClick={reload}>
          Riprova
        </Button>
      </div>
    )
  }
  if (templates === null) return null

  const origin = originId
    ? templates.find((template) => template.id === originId)
    : undefined

  async function saved(template: TemplateOf<P>) {
    put(template)
    setMode(undefined)
    try {
      await link(template)
      setDone(`Modello “${template.name}” salvato.`)
    } catch (caught) {
      setFailure(
        `Modello “${template.name}” salvato, ma non collegato: “Aggiorna il modello” non comparirà qui. ${errorMessage(caught)}`,
      )
    }
  }

  async function update(template: TemplateOf<P>) {
    setFailure(undefined)
    setBusy(true)
    try {
      put(await repo.replaceContent(template.id, content()))
      setMode(undefined)
      setDone(`Modello “${template.name}” aggiornato.`)
    } catch (caught) {
      setFailure(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 pt-4">
      {mode === undefined && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setDone(undefined)
              setFailure(undefined)
              setMode('save')
            }}
          >
            Salva come modello
          </Button>
          {origin && (
            <Button
              variant="secondary"
              onClick={() => {
                setDone(undefined)
                setFailure(undefined)
                setMode('update')
              }}
            >
              {`Aggiorna il modello “${origin.name}”`}
            </Button>
          )}
        </div>
      )}

      {mode === 'save' && (
        <SaveTemplateForm
          repo={repo}
          householdId={householdId}
          defaultName={defaultName}
          takenNames={templates.map((template) => template.name)}
          content={content}
          keeps={keeps}
          onSaved={(template) => void saved(template)}
          onCancel={() => setMode(undefined)}
        />
      )}

      {mode === 'update' && origin && (
        <div
          role="group"
          aria-label="Conferma aggiornamento del modello"
          className="flex flex-col gap-3 rounded-lg bg-amber-50 p-3 ring-1 ring-amber-200"
        >
          <p className="text-sm text-amber-950">
            {updateQuestion(origin.name)}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              busy={busy}
              onClick={() => void update(origin)}
            >
              Sì, sovrascrivi
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setMode(undefined)}
            >
              No
            </Button>
          </div>
        </div>
      )}

      {done && <Notice kind="success">{done}</Notice>}
      {failure && <Notice kind="error">{failure}</Notice>}
    </div>
  )
}

interface SaveTemplateFormProps<P> {
  repo: TemplateRepo<P>
  householdId: string
  defaultName: string
  takenNames: string[]
  content: () => P
  keeps: string
  onSaved: (template: TemplateOf<P>) => void
  onCancel: () => void
}

function SaveTemplateForm<P>({
  repo,
  householdId,
  defaultName,
  takenNames,
  content,
  keeps,
  onSaved,
  onCancel,
}: SaveTemplateFormProps<P>) {
  const [name, setName] = useState(defaultName)
  const [description, setDescription] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const parsed = templateFormSchema(takenNames).safeParse({
      name,
      description,
    })
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setBusy(true)
    try {
      onSaved(
        await repo.create({
          householdId,
          name: parsed.data.name,
          description: parsed.data.description,
          content: content(),
        }),
      )
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={save}
      noValidate
      aria-label="Salva come modello"
      className="flex flex-col gap-3"
    >
      <TextField
        label="Nome del modello"
        value={name}
        onChange={setName}
        error={errors.name}
        autoComplete="off"
      />
      <TextField
        label="Descrizione (facoltativa)"
        value={description}
        onChange={setDescription}
        error={errors.description}
        autoComplete="off"
      />
      <p className="text-sm text-slate-600">{keeps}</p>
      {failure && <Notice kind="error">{failure}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy}>
          Salva modello
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          Annulla
        </Button>
      </div>
    </form>
  )
}
