import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { NeedsConnection, OnlineOnly } from '@/components/OnlineOnly.tsx'
import { TextField } from '@/components/TextField.tsx'
import { hashOf } from '@/app/routes.ts'
import { navigate } from '@/app/useRoute.ts'
import { listsRepo, type ListChanges } from '@/data/listsRepo.ts'
import type { ShoppingChange } from '@/data/shoppingRealtime.ts'
import type {
  FieldDefinition,
  ListItem,
  ShoppingCategory,
  ShoppingList,
} from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { useOnline } from '@/lib/useOnline.ts'
import { listNameSchema } from '@/lib/validation/shoppingForms.ts'
import { ListTemplateActions } from './ListTemplateActions.tsx'
import type { ShoppingActions } from './shoppingActions.ts'

interface ListSettingsProps {
  householdId: string
  list: ShoppingList
  items: readonly ListItem[]
  categories: readonly ShoppingCategory[]
  /** Custom fields of the list, in order. */
  fields?: readonly FieldDefinition[]
  apply: (change: ShoppingChange) => void
  /** Rename and archive also work without a connection (queue). */
  actions: ShoppingActions
  onClose: () => void
}

/**
 * Rename, archive or delete a list; save it as a template. Deleting asks
 * first, inside the page.
 */
export function ListSettings({
  householdId,
  list,
  items,
  categories,
  fields = [],
  apply,
  actions,
  onClose,
}: ListSettingsProps) {
  const [name, setName] = useState(list.name)
  const [error, setError] = useState<string>()
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState<'rename' | 'archive' | 'delete'>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const online = useOnline()

  async function run(kind: 'rename' | 'archive', changes: ListChanges) {
    setFailure(undefined)
    setBusy(kind)
    try {
      await actions.updateList(list, changes)
      onClose()
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(undefined)
    }
  }

  function rename(event: FormEvent) {
    event.preventDefault()
    const parsed = listNameSchema.safeParse(name)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message)
      return
    }
    setError(undefined)
    void run('rename', { name: parsed.data })
  }

  async function remove() {
    setFailure(undefined)
    setBusy('delete')
    try {
      await listsRepo.remove(list.id)
      apply({ table: 'lists', kind: 'delete', id: list.id })
      // The deleted list must not come back with the Back button
      navigate({ name: 'lists' }, { replace: true })
    } catch (caught) {
      setFailure(errorMessage(caught))
      setBusy(undefined)
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
      <form onSubmit={rename} noValidate className="flex flex-col gap-3">
        <TextField
          label="Nome della lista"
          value={name}
          onChange={setName}
          error={error}
          autoComplete="off"
        />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" busy={busy === 'rename'} disabled={!!busy}>
            Rinomina
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={!!busy}>
            Chiudi
          </Button>
        </div>
      </form>

      <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
        <Button
          variant="secondary"
          busy={busy === 'archive'}
          disabled={!!busy}
          onClick={() => void run('archive', { archived: !list.archived })}
        >
          {list.archived ? 'Ripristina dall’archivio' : 'Archivia'}
        </Button>
        {!confirmDelete && (
          <Button
            variant="danger"
            disabled={!!busy || !online}
            onClick={() => setConfirmDelete(true)}
          >
            Elimina lista
          </Button>
        )}
      </div>
      {!confirmDelete && <NeedsConnection what="eliminare la lista" />}

      <a
        href={hashOf({ name: 'listFields', listId: list.id })}
        className="self-start text-teal-800 underline underline-offset-2"
      >
        {fields.length === 0
          ? 'Campi delle voci'
          : `Campi delle voci (${fields.length})`}
      </a>

      {confirmDelete && (
        <div
          role="group"
          aria-label="Conferma eliminazione"
          className="flex flex-col gap-3 rounded-lg bg-red-50 p-3 ring-1 ring-red-200"
        >
          <p className="text-sm text-red-900">
            Eliminare la lista “{list.name}” con tutte le sue voci? Non si può
            annullare. I suggerimenti dei prodotti restano.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              busy={busy === 'delete'}
              disabled={!!busy || !online}
              onClick={() => void remove()}
            >
              Sì, elimina
            </Button>
            <Button
              variant="secondary"
              disabled={!!busy}
              onClick={() => setConfirmDelete(false)}
            >
              No
            </Button>
          </div>
        </div>
      )}

      {failure && <Notice kind="error">{failure}</Notice>}

      <OnlineOnly what="salvare o aggiornare un modello">
        <ListTemplateActions
          householdId={householdId}
          list={list}
          items={items}
          categories={categories}
          fields={fields}
          apply={apply}
        />
      </OnlineOnly>
    </div>
  )
}
