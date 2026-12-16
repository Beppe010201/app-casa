import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import type { TemplateChanges } from '@/data/templatesRepo.ts'
import type { TemplateOf } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { useOnline } from '@/lib/useOnline.ts'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import { templateFormSchema } from '@/lib/validation/shoppingForms.ts'
import { useTemplates, type TemplateRepo } from './useTemplates.ts'

/** What the Modelli page needs from a templates repository. */
export interface ManagedTemplateRepo<P> extends TemplateRepo<P> {
  update: (id: string, changes: TemplateChanges) => Promise<TemplateOf<P>>
  remove: (id: string) => Promise<void>
}

interface TemplatesGroupProps<P> {
  repo: ManagedTemplateRepo<P>
  householdId: string
  title: string
  /** Shown when there is no template of this type. */
  empty: string
  /** One short line under the name, e.g. "Progetto · 3 sezioni". */
  summary: (content: P) => string
  /** The content, shown on request (read only). */
  details: (content: P) => ReactNode
  /** Said before deleting: what stays. */
  keepsOnDelete: string
}

/**
 * Settings → Modelli: one group (events or calendars). Name and description
 * change here; the content changes from where the template was saved
 * ("Aggiorna il modello").
 */
export function TemplatesGroup<P>({
  repo,
  householdId,
  title,
  empty,
  summary,
  details,
  keepsOnDelete,
}: TemplatesGroupProps<P>) {
  const headingId = useId()
  const state = useTemplates(repo, householdId)
  const [announcement, setAnnouncement] = useState('')
  const templates = [...(state.templates ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name, 'it'),
  )

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h3 id={headingId} className="text-lg font-semibold">
        {title}
      </h3>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {state.loadError ? (
        <div className="flex flex-col gap-2">
          <Notice kind="error">{state.loadError}</Notice>
          <Button variant="link" className="self-start" onClick={state.reload}>
            Riprova
          </Button>
        </div>
      ) : state.templates === null ? (
        <p role="status" className="text-slate-500">
          Caricamento…
        </p>
      ) : templates.length === 0 ? (
        <p className="text-slate-600">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {templates.map((template) => (
            <li key={template.id}>
              <TemplateCard
                repo={repo}
                template={template}
                otherNames={templates
                  .filter((other) => other.id !== template.id)
                  .map((other) => other.name)}
                summary={summary}
                details={details}
                keepsOnDelete={keepsOnDelete}
                onSaved={(saved) => {
                  state.put(saved)
                  setAnnouncement(`Modello “${saved.name}” salvato`)
                }}
                onDeleted={() => {
                  state.drop(template.id)
                  setAnnouncement(`Modello “${template.name}” eliminato`)
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

interface TemplateCardProps<P> {
  repo: ManagedTemplateRepo<P>
  template: TemplateOf<P>
  otherNames: string[]
  summary: (content: P) => string
  details: (content: P) => ReactNode
  keepsOnDelete: string
  onSaved: (template: TemplateOf<P>) => void
  onDeleted: () => void
}

function TemplateCard<P>({
  repo,
  template,
  otherNames,
  summary,
  details,
  keepsOnDelete,
  onSaved,
  onDeleted,
}: TemplateCardProps<P>) {
  const [showContent, setShowContent] = useState(false)
  const [panel, setPanel] = useState<'edit' | 'delete'>()
  const [failure, setFailure] = useState<string>()
  const [deleting, setDeleting] = useState(false)
  const online = useOnline()
  const { content } = template

  async function remove() {
    setFailure(undefined)
    setDeleting(true)
    try {
      await repo.remove(template.id)
      onDeleted()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setDeleting(false)
    }
  }

  return (
    <article
      aria-label={template.name}
      className="flex flex-col gap-3 rounded-lg bg-white p-3 ring-1 ring-slate-200"
    >
      <div className="flex flex-col">
        <h4 className="font-medium wrap-break-word">{template.name}</h4>
        {template.description && (
          <p className="text-sm wrap-break-word text-slate-600">
            {template.description}
          </p>
        )}
        {content !== null && (
          <p className="text-sm text-slate-500">{summary(content)}</p>
        )}
      </div>

      {content === null && (
        <Notice kind="error">
          Modello non leggibile: forse è stato salvato da una versione più
          recente dell’app, oppure è rovinato. Si può solo eliminare.
        </Notice>
      )}

      {content !== null && showContent && (
        <div className="rounded-lg bg-slate-50 p-2 text-sm">
          {details(content)}
        </div>
      )}

      {panel === undefined && (
        <div className="flex flex-wrap gap-2">
          {content !== null && (
            <>
              <Button
                variant="secondary"
                className="px-3"
                aria-expanded={showContent}
                onClick={() => setShowContent((value) => !value)}
              >
                {showContent ? 'Nascondi il contenuto' : 'Mostra il contenuto'}
              </Button>
              <Button
                variant="secondary"
                className="px-3"
                disabled={!online}
                onClick={() => setPanel('edit')}
              >
                Modifica
              </Button>
            </>
          )}
          <Button
            variant="danger"
            className="px-3"
            disabled={!online}
            onClick={() => {
              setFailure(undefined)
              setPanel('delete')
            }}
          >
            Elimina
          </Button>
        </div>
      )}

      {panel === 'edit' && (
        <TemplateNameForm
          template={template}
          otherNames={otherNames}
          update={(changes) => repo.update(template.id, changes)}
          onSaved={(saved) => {
            setPanel(undefined)
            onSaved(saved)
          }}
          onCancel={() => setPanel(undefined)}
        />
      )}

      {panel === 'delete' && (
        <div
          role="group"
          aria-label="Conferma eliminazione"
          className="flex flex-col gap-3 rounded-lg bg-red-50 p-3 ring-1 ring-red-200"
        >
          <p className="text-sm text-red-900">
            {`Eliminare il modello “${template.name}”? ${keepsOnDelete}`}
          </p>
          {failure && <Notice kind="error">{failure}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              busy={deleting}
              onClick={() => void remove()}
            >
              Sì, elimina
            </Button>
            <Button
              variant="secondary"
              disabled={deleting}
              onClick={() => setPanel(undefined)}
            >
              No
            </Button>
          </div>
        </div>
      )}
    </article>
  )
}

interface TemplateNameFormProps<T> {
  template: { name: string; description: string | null }
  otherNames: string[]
  update: (changes: TemplateChanges) => Promise<T>
  onSaved: (template: T) => void
  onCancel: () => void
}

/** Name and description of a template (any type). */
export function TemplateNameForm<T>({
  template,
  otherNames,
  update,
  onSaved,
  onCancel,
}: TemplateNameFormProps<T>) {
  const [name, setName] = useState(template.name)
  const [description, setDescription] = useState(template.description ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    setFailure(undefined)
    const parsed = templateFormSchema(otherNames).safeParse({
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
      onSaved(await update(parsed.data))
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={save}
      noValidate
      aria-label={`Modifica ${template.name}`}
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
      {failure && <Notice kind="error">{failure}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy}>
          Salva
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          Annulla
        </Button>
      </div>
    </form>
  )
}
