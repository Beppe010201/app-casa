import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { hashOf } from '@/app/routes.ts'
import { itemsOf } from './shoppingState.ts'
import { ListScreen } from './ListScreen.tsx'
import { ListsScreen } from './ListsScreen.tsx'
import { useShopping } from './useShopping.ts'

interface ShoppingSectionProps {
  householdId: string
  /** The open list, or null for the list of lists. */
  listId: string | null
}

/** The Shopping section: all the lists, or one list. */
export function ShoppingSection({ householdId, listId }: ShoppingSectionProps) {
  const { state, apply, reload } = useShopping(householdId, listId)

  const status = (
    <>
      {state.loadError && (
        <div className="flex flex-col gap-2">
          <Notice kind="error">{state.loadError}</Notice>
          <Button variant="secondary" className="self-start" onClick={reload}>
            Riprova
          </Button>
        </div>
      )}
      {state.realtime === 'offline' && (
        <p role="status" className="text-sm text-amber-800">
          Aggiornamenti in tempo reale sospesi: riprovo da solo.
        </p>
      )}
    </>
  )

  if (state.lists === null || state.categories === null) {
    return (
      <div className="flex flex-col gap-4">
        {status}
        {!state.loadError && (
          <p role="status" className="text-slate-500">
            Caricamento…
          </p>
        )}
      </div>
    )
  }

  if (listId === null) {
    return (
      <div className="flex flex-col gap-4">
        {status}
        <ListsScreen
          householdId={householdId}
          lists={state.lists}
          apply={apply}
        />
      </div>
    )
  }

  const list = state.lists.find((candidate) => candidate.id === listId)
  if (!list) {
    return (
      <div className="flex flex-col gap-4">
        {status}
        <p className="text-slate-600">
          Questa lista non esiste più: forse è stata eliminata.
        </p>
        <a
          href={hashOf({ name: 'lists' })}
          className="self-start text-teal-800 underline underline-offset-2"
        >
          Torna alle liste
        </a>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {status}
      <ListScreen
        // A new editor state for each list
        key={list.id}
        householdId={householdId}
        list={list}
        categories={state.categories}
        items={itemsOf(state, list.id)}
        apply={apply}
        reload={reload}
      />
    </div>
  )
}
