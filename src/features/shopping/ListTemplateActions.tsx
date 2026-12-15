import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { TextField } from '@/components/TextField.tsx'
import { listsRepo } from '@/data/listsRepo.ts'
import type { ShoppingChange } from '@/data/shoppingRealtime.ts'
import { templatesRepo } from '@/data/templatesRepo.ts'
import type {
  FieldDefinition,
  ListItem,
  ListTemplate,
  ShoppingCategory,
  ShoppingList,
} from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { templateFromItems } from '@/lib/templates/listTemplate.ts'
import { fieldErrors } from '@/lib/validation/fieldErrors.ts'
import { templateFormSchema } from '@/lib/validation/shoppingForms.ts'
import { itemCount, useListTemplates } from './useListTemplates.ts'

interface ListTemplateActionsProps {
  householdId: string
  list: ShoppingList
  items: readonly ListItem[]
  categories: readonly ShoppingCategory[]
  /** Custom fields of the list: they go into the template with the values. */
  fields?: readonly FieldDefinition[]
  apply: (change: ShoppingChange) => void
}

/**
 * In "Gestisci" of a list: save it as a new template, or (for a list made from
 * a template that still exists) write its items over that template. Both copy
 * every item without its check, and a product listed twice only once.
 */
export function ListTemplateActions({
  householdId,
  list,
  items,
  categories,
  fields = [],
  apply,
}: ListTemplateActionsProps) {
  const { templates, loadError, reload, put } = useListTemplates(householdId)
  const [mode, setMode] = useState<'save' | 'update'>()
  const [done, setDone] = useState<string>()
  const [unlinked, setUnlinked] = useState<{
    template: ListTemplate
    message: string
  }>()
  const [linking, setLinking] = useState(false)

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

  const origin = list.templateId
    ? templates.find((template) => template.id === list.templateId)
    : undefined
  const empty = items.length === 0
  const content = () => templateFromItems(items, categories, fields)

  function finished(template: ListTemplate, message: string) {
    put(template)
    setMode(undefined)
    setDone(message)
  }

  /** The list becomes "made from" the new template: "Aggiorna" works at once. */
  async function link(template: ListTemplate) {
    setLinking(true)
    try {
      apply({
        table: 'lists',
        kind: 'upsert',
        row: await listsRepo.linkTemplate(list.id, template.id),
      })
      setUnlinked(undefined)
      setDone(`Modello “${template.name}” salvato e collegato a questa lista.`)
    } catch (caught) {
      setDone(undefined)
      setUnlinked({ template, message: errorMessage(caught) })
    } finally {
      setLinking(false)
    }
  }

  function saved(template: ListTemplate) {
    put(template)
    setMode(undefined)
    void link(template)
  }

  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 pt-4">
      {mode === undefined && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={empty}
            onClick={() => {
              setDone(undefined)
              setMode('save')
            }}
          >
            Salva come modello
          </Button>
          {origin && (
            <Button
              variant="secondary"
              disabled={empty}
              onClick={() => {
                setDone(undefined)
                setMode('update')
              }}
            >
              {`Aggiorna il modello “${origin.name}”`}
            </Button>
          )}
        </div>
      )}
      {mode === undefined && empty && (
        <p className="text-sm text-slate-600">
          La lista è vuota: aggiungi qualche voce per farne un modello.
        </p>
      )}

      {mode === 'save' && (
        <SaveTemplateForm
          householdId={householdId}
          defaultName={list.name}
          takenNames={templates.map((template) => template.name)}
          content={content}
          onSaved={saved}
          onCancel={() => setMode(undefined)}
        />
      )}

      {mode === 'update' && origin && (
        <ConfirmUpdate
          template={origin}
          itemTotal={content().items.length}
          content={content}
          onUpdated={(template) =>
            finished(template, `Modello “${template.name}” aggiornato.`)
          }
          onCancel={() => setMode(undefined)}
        />
      )}

      {done && <Notice kind="success">{done}</Notice>}
      {unlinked && (
        <div className="flex flex-col gap-2">
          <Notice kind="error">
            {`Modello “${unlinked.template.name}” salvato, ma questa lista non è stata collegata: “Aggiorna il modello” non comparirà qui. ${unlinked.message}`}
          </Notice>
          <Button
            variant="secondary"
            className="self-start"
            busy={linking}
            onClick={() => void link(unlinked.template)}
          >
            Collega di nuovo
          </Button>
        </div>
      )}
    </div>
  )
}

interface SaveTemplateFormProps {
  householdId: string
  defaultName: string
  takenNames: string[]
  content: () => ReturnType<typeof templateFromItems>
  onSaved: (template: ListTemplate) => void
  onCancel: () => void
}

function SaveTemplateForm({
  householdId,
  defaultName,
  takenNames,
  content,
  onSaved,
  onCancel,
}: SaveTemplateFormProps) {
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
        await templatesRepo.create({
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
      <p className="text-sm text-slate-600">
        Il modello ricorda tutte le voci, senza le spunte.
      </p>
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

interface ConfirmUpdateProps {
  template: ListTemplate
  itemTotal: number
  content: () => ReturnType<typeof templateFromItems>
  onUpdated: (template: ListTemplate) => void
  onCancel: () => void
}

function ConfirmUpdate({
  template,
  itemTotal,
  content,
  onUpdated,
  onCancel,
}: ConfirmUpdateProps) {
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function update() {
    setFailure(undefined)
    setBusy(true)
    try {
      onUpdated(await templatesRepo.replaceContent(template.id, content()))
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <div
      role="group"
      aria-label="Conferma aggiornamento del modello"
      className="flex flex-col gap-3 rounded-lg bg-amber-50 p-3 ring-1 ring-amber-200"
    >
      <p className="text-sm text-amber-950">
        {`Sovrascrivere il modello “${template.name}” con le voci attuali di questa lista (${itemCount(itemTotal)}, senza spunte)? Le voci che il modello ha adesso andranno perse. Le altre liste non cambiano.`}
      </p>
      {failure && <Notice kind="error">{failure}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button variant="danger" busy={busy} onClick={() => void update()}>
          Sì, sovrascrivi
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          No
        </Button>
      </div>
    </div>
  )
}
