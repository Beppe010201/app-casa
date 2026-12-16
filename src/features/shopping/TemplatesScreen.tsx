import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { NeedsConnection } from '@/components/OnlineOnly.tsx'
import { TextField } from '@/components/TextField.tsx'
import {
  calendarTemplatesRepo,
  eventTemplatesRepo,
  templatesRepo,
} from '@/data/templatesRepo.ts'
import type { ShoppingChange } from '@/data/shoppingRealtime.ts'
import type { ListTemplate, ShoppingCategory } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import {
  CalendarTemplateDetails,
  EventTemplateDetails,
} from '@/features/templates/TemplateDetails.tsx'
import { TemplatesGroup } from '@/features/templates/TemplatesGroup.tsx'
import {
  calendarTemplateSummary,
  eventTemplateSummary,
} from '@/features/templates/templateSummaries.ts'
import { formatAmount } from '@/lib/shopping/quantity.ts'
import { useOnline } from '@/lib/useOnline.ts'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import { templateFormSchema } from '@/lib/validation/shoppingForms.ts'
import { FromTemplateForm } from './FromTemplateForm.tsx'
import {
  isReadable,
  itemCount,
  sortTemplates,
  useListTemplates,
  type ListTemplatesState,
} from './useListTemplates.ts'

interface TemplatesScreenProps {
  householdId: string
  categories: ShoppingCategory[]
  apply: (change: ShoppingChange) => void
}

/**
 * Settings → Modelli: one page, templates grouped by type (lists, events and
 * projects, calendars). The content is read-only here: a template changes
 * from where it was saved ("Aggiorna il modello").
 */
export function TemplatesScreen({
  householdId,
  categories,
  apply,
}: TemplatesScreenProps) {
  const state = useListTemplates(householdId)
  const [announcement, setAnnouncement] = useState('')

  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <NeedsConnection what="creare liste dai modelli o modificare i modelli" />
      <section
        aria-labelledby="templates-lists"
        className="flex flex-col gap-3"
      >
        <h3 id="templates-lists" className="text-lg font-semibold">
          Liste
        </h3>
        {state.loadError ? (
          <div className="flex flex-col gap-2">
            <Notice kind="error">{state.loadError}</Notice>
            <Button
              variant="link"
              className="self-start"
              onClick={state.reload}
            >
              Riprova
            </Button>
          </div>
        ) : state.templates === null ? (
          <p role="status" className="text-slate-500">
            Caricamento…
          </p>
        ) : state.templates.length === 0 ? (
          <p className="text-slate-600">
            Nessun modello di lista. Per crearne uno apri una lista, poi
            “Gestisci” → “Salva come modello”.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {sortTemplates(state.templates).map((template) => (
              <li key={template.id}>
                <TemplateCard
                  householdId={householdId}
                  template={template}
                  all={state.templates ?? []}
                  categories={categories}
                  apply={apply}
                  state={state}
                  announce={setAnnouncement}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
      <TemplatesGroup
        repo={eventTemplatesRepo}
        householdId={householdId}
        title="Eventi e progetti"
        empty="Nessun modello di evento o di progetto. Per crearne uno apri un evento o un progetto, poi “Salva come modello”."
        summary={eventTemplateSummary}
        details={(content) => <EventTemplateDetails content={content} />}
        keepsOnDelete="Gli eventi e i progetti creati da questo modello restano."
      />
      <TemplatesGroup
        repo={calendarTemplatesRepo}
        householdId={householdId}
        title="Calendari"
        empty="Nessun modello di calendario. Per crearne uno vai in Impostazioni → Calendari, modifica un calendario, poi “Salva come modello”."
        summary={calendarTemplateSummary}
        details={(content) => <CalendarTemplateDetails content={content} />}
        keepsOnDelete="I calendari creati da questo modello restano."
      />
    </div>
  )
}

interface TemplateCardProps {
  householdId: string
  template: ListTemplate
  all: ListTemplate[]
  categories: ShoppingCategory[]
  apply: (change: ShoppingChange) => void
  state: ListTemplatesState
  announce: (message: string) => void
}

type Panel = 'edit' | 'new-list' | 'delete'

function TemplateCard({
  householdId,
  template,
  all,
  categories,
  apply,
  state,
  announce,
}: TemplateCardProps) {
  const [showItems, setShowItems] = useState(false)
  const [panel, setPanel] = useState<Panel>()
  const online = useOnline()
  const [failure, setFailure] = useState<string>()
  const [deleting, setDeleting] = useState(false)
  const categoryById = new Map(categories.map((c) => [c.id, c]))

  async function remove() {
    setFailure(undefined)
    setDeleting(true)
    try {
      await templatesRepo.remove(template.id)
      state.drop(template.id)
      announce(`Modello “${template.name}” eliminato`)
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
        {isReadable(template) && (
          <p className="text-sm text-slate-500">
            {itemCount(template.content.items.length)}
          </p>
        )}
      </div>

      {!isReadable(template) && (
        <Notice kind="error">
          Modello non leggibile: forse è stato salvato da una versione più
          recente dell’app, oppure è rovinato. Si può solo eliminare.
        </Notice>
      )}

      {isReadable(template) && showItems && (
        <ul
          aria-label={`Voci di ${template.name}`}
          className="flex flex-col gap-1 rounded-lg bg-slate-50 p-1 text-sm sm:p-2"
        >
          {template.content.items.length === 0 && (
            <li className="text-slate-600">Nessuna voce.</li>
          )}
          {template.content.items.map((item) => {
            const category = item.categoryId
              ? categoryById.get(item.categoryId)
              : undefined
            const categoryName = category?.name ?? item.categoryName
            const amount = formatAmount(item.quantity, item.unit)
            return (
              <li key={item.name} className="flex gap-2">
                <span aria-hidden="true" className="w-5 text-center">
                  {category?.icon ?? ''}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="wrap-break-word">
                    {item.name}
                    {amount && (
                      <span className="text-slate-600">{` · ${amount}`}</span>
                    )}
                    {categoryName && (
                      <span className="text-slate-500">{` · ${categoryName}`}</span>
                    )}
                  </span>
                  {item.note && (
                    <span className="wrap-break-word text-slate-500">
                      {item.note}
                    </span>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      )}

      {panel === undefined && (
        <div className="flex flex-wrap gap-2">
          {isReadable(template) && (
            <>
              <Button
                variant="secondary"
                className="px-3"
                aria-expanded={showItems}
                onClick={() => setShowItems((value) => !value)}
              >
                {showItems ? 'Nascondi le voci' : 'Mostra le voci'}
              </Button>
              <Button
                variant="secondary"
                className="px-3"
                disabled={!online}
                onClick={() => setPanel('new-list')}
              >
                Nuova lista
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
        <TemplateEditor
          template={template}
          otherNames={all
            .filter((other) => other.id !== template.id)
            .map((other) => other.name)}
          onSaved={(saved) => {
            state.put(saved)
            setPanel(undefined)
            announce(`Modello “${saved.name}” salvato`)
          }}
          onCancel={() => setPanel(undefined)}
        />
      )}

      {panel === 'new-list' && isReadable(template) && (
        <FromTemplateForm
          householdId={householdId}
          template={template}
          categories={categories}
          apply={apply}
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
            {`Eliminare il modello “${template.name}”? Le liste create da questo modello restano.`}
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

interface TemplateEditorProps {
  template: ListTemplate
  otherNames: string[]
  onSaved: (template: ListTemplate) => void
  onCancel: () => void
}

/** Name and description; the items change from a list ("Aggiorna il modello"). */
function TemplateEditor({
  template,
  otherNames,
  onSaved,
  onCancel,
}: TemplateEditorProps) {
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
      onSaved(await templatesRepo.update(template.id, parsed.data))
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
