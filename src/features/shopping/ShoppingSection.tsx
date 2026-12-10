import { hashOf } from '@/app/routes.ts'
import { CategoriesScreen } from './CategoriesScreen.tsx'
import { itemsOf } from './shoppingState.ts'
import { ShoppingLoading, ShoppingStatus } from './ShoppingStatus.tsx'
import { ListScreen } from './ListScreen.tsx'
import { ListsScreen } from './ListsScreen.tsx'
import { ProductsScreen } from './ProductsScreen.tsx'
import { TemplatesScreen } from './TemplatesScreen.tsx'
import { ShoppingUser } from './shoppingUser.ts'
import { useShopping } from './useShopping.ts'

interface SectionProps {
  /** Signed-in user: owner of the copy on the device and of the queue. */
  userId: string
  householdId: string
}

interface ShoppingSectionProps extends SectionProps {
  /** The open list, or null for the list of lists. */
  listId: string | null
}

/** The Shopping section: all the lists, or one list. */
export function ShoppingSection({
  userId,
  householdId,
  listId,
}: ShoppingSectionProps) {
  return (
    <ShoppingUser value={userId}>
      <ShoppingPages
        userId={userId}
        householdId={householdId}
        listId={listId}
      />
    </ShoppingUser>
  )
}

function ShoppingPages({ userId, householdId, listId }: ShoppingSectionProps) {
  const { state, apply, reload, actions } = useShopping(
    userId,
    householdId,
    listId,
  )
  const status = <ShoppingStatus state={state} reload={reload} />

  if (state.lists === null || state.categories === null) {
    return (
      <div className="flex flex-col gap-4">
        {status}
        <ShoppingLoading state={state} />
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
          categories={state.categories}
          apply={apply}
          actions={actions}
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
        products={state.products ?? []}
        items={itemsOf(state, list.id)}
        apply={apply}
        actions={actions}
      />
    </div>
  )
}

/** Settings → Categorie: the categories of the house, kept up to date. */
export function CategoriesSection({ userId, householdId }: SectionProps) {
  const { state, apply, reload } = useShopping(userId, householdId, null)
  return (
    <ShoppingUser value={userId}>
      <div className="flex flex-col gap-4">
        <ShoppingStatus state={state} reload={reload} />
        {state.categories === null ? (
          <ShoppingLoading state={state} />
        ) : (
          <CategoriesScreen
            householdId={householdId}
            categories={state.categories}
            apply={apply}
            reload={reload}
          />
        )}
      </div>
    </ShoppingUser>
  )
}

/** Settings → Prodotti frequenti: the catalog, kept up to date. */
export function ProductsSection({ userId, householdId }: SectionProps) {
  const { state, apply, reload } = useShopping(userId, householdId, null)
  return (
    <ShoppingUser value={userId}>
      <div className="flex flex-col gap-4">
        <ShoppingStatus state={state} reload={reload} />
        {state.products === null || state.categories === null ? (
          <ShoppingLoading state={state} />
        ) : (
          <ProductsScreen
            products={state.products}
            categories={state.categories}
            apply={apply}
          />
        )}
      </div>
    </ShoppingUser>
  )
}

/** Settings → Modelli: the categories are needed to make a list from one. */
export function TemplatesSection({ userId, householdId }: SectionProps) {
  const { state, apply, reload } = useShopping(userId, householdId, null)
  return (
    <ShoppingUser value={userId}>
      <div className="flex flex-col gap-4">
        <ShoppingStatus state={state} reload={reload} />
        {state.categories === null ? (
          <ShoppingLoading state={state} />
        ) : (
          <TemplatesScreen
            householdId={householdId}
            categories={state.categories}
            apply={apply}
          />
        )}
      </div>
    </ShoppingUser>
  )
}
