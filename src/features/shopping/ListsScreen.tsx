import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { OnlineOnly } from '@/components/OnlineOnly.tsx'
import { TextField } from '@/components/TextField.tsx'
import { hashOf } from '@/app/routes.ts'
import { navigate } from '@/app/useRoute.ts'
import type { ShoppingCategory, ShoppingList } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { listNameSchema } from '@/lib/validation/shoppingForms.ts'
import type { ShoppingChange } from '@/data/shoppingRealtime.ts'
import { NewListFromTemplate } from './NewListFromTemplate.tsx'
import type { ShoppingActions } from './shoppingActions.ts'

interface ListsScreenProps {
  householdId: string
  lists: ShoppingList[]
  /** For the items of a list made from a template. */
  categories: ShoppingCategory[]
  apply: (change: ShoppingChange) => void
  /** Creating a list also works without a connection (queue). */
  actions: ShoppingActions
}

const collator = new Intl.Collator('it', { sensitivity: 'base', numeric: true })

function sortLists(lists: readonly ShoppingList[]): ShoppingList[] {
  return [...lists].sort(
    (a, b) =>
      a.position - b.position ||
      a.createdAt.localeCompare(b.createdAt) ||
      collator.compare(a.name, b.name),
  )
}

function ListLinks({ lists }: { lists: ShoppingList[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {lists.map((list) => (
        <li key={list.id}>
          <a
            href={hashOf({ name: 'list', listId: list.id })}
            className="flex min-h-11 items-center justify-between rounded-lg bg-slate-50 px-3 py-2 font-medium ring-1 ring-slate-200 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
          >
            <span className="min-w-0 wrap-break-word">{list.name}</span>
            <span aria-hidden="true" className="text-slate-400">
              ›
            </span>
          </a>
        </li>
      ))}
    </ul>
  )
}

/** All the lists of the house; creates new ones. */
export function ListsScreen({
  householdId,
  lists,
  categories,
  apply,
  actions,
}: ListsScreenProps) {
  const [name, setName] = useState('')
  const [error, setError] = useState<string>()
  const [failure, setFailure] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [showArchived, setShowArchived] = useState(false)

  const active = sortLists(lists.filter((list) => !list.archived))
  const archived = sortLists(lists.filter((list) => list.archived))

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
      const listId = await actions.createList(parsed.data)
      setName('')
      navigate({ name: 'list', listId })
    } catch (caught) {
      setFailure(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {active.length > 0 ? (
        <ListLinks lists={active} />
      ) : (
        <p className="text-slate-600">Nessuna lista: creane una qui sotto.</p>
      )}

      <form onSubmit={create} noValidate className="flex flex-col gap-3">
        <TextField
          label="Nuova lista"
          placeholder="Es. Spesa settimanale"
          value={name}
          onChange={setName}
          error={error}
          autoComplete="off"
        />
        {failure && <Notice kind="error">{failure}</Notice>}
        <Button type="submit" busy={busy} className="self-start">
          Crea lista
        </Button>
      </form>

      <OnlineOnly what="creare una lista da un modello">
        <NewListFromTemplate
          householdId={householdId}
          categories={categories}
          apply={apply}
        />
      </OnlineOnly>

      {archived.length > 0 && (
        <div className="flex flex-col gap-2">
          <Button
            variant="link"
            className="self-start"
            aria-expanded={showArchived}
            onClick={() => setShowArchived((value) => !value)}
          >
            {showArchived
              ? 'Nascondi le liste archiviate'
              : `Liste archiviate (${archived.length})`}
          </Button>
          {showArchived && <ListLinks lists={archived} />}
        </div>
      )}
    </div>
  )
}
