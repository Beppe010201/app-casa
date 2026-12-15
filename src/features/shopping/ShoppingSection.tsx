import { hashOf } from '@/app/routes.ts'
import { OnlineOnly } from '@/components/OnlineOnly.tsx'
import { FieldsEditor } from '@/features/fields/FieldsEditor.tsx'
import { listFields } from '@/features/fields/fieldsOf.ts'
import { CategoriesScreen } from './CategoriesScreen.tsx'
import { itemsOf } from './shoppingState.ts'
import { ShoppingLoading, ShoppingStatus } from './ShoppingStatus.tsx'
import { ListScreen } from './ListScreen.tsx'
import { ListsScreen } from './ListsScreen.tsx'
import { ProductsScreen } from './ProductsScreen.tsx'
import { TemplatesScreen } from './TemplatesScreen.tsx'
import { ShoppingUser } from './shoppingUser.ts'
import { useShopping } from './useShopping.ts'

type Shopping = ReturnType<typeof useShopping>

/** The status lines of the section, from the shopping data. */
function Status({ shopping }: { shopping: Shopping }) {
  return (
    <ShoppingStatus
      state={shopping.state}
      reload={shopping.reload}
      sync={shopping.sync}
      discarded={shopping.discarded}
      onDismissDiscarded={shopping.dismissDiscarded}
    />
  )
}

interface SectionProps {
  /** Signed-in user: owner of the copy on the device and of the queue. */
  userId: string
  householdId: string
}

interface ShoppingSectionProps extends SectionProps {
  /** The open list, or null for the list of lists. */
  listId: string | null
  /** Its custom fields instead of its items. */
  fieldsPage?: boolean
}

/** The Shopping section: all the lists, or one list. */
export function ShoppingSection(props: ShoppingSectionProps) {
  return (
    <ShoppingUser value={props.userId}>
      <ShoppingPages {...props} />
    </ShoppingUser>
  )
}

function ShoppingPages({
  userId,
  householdId,
  listId,
  fieldsPage = false,
}: ShoppingSectionProps) {
  const shopping = useShopping(userId, householdId, listId)
  const { state, apply, actions } = shopping
  const status = <Status shopping={shopping} />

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

  const fields = listFields(state.fields ?? [], list.id)

  if (fieldsPage) {
    return (
      <div className="flex flex-col gap-4">
        <a
          href={hashOf({ name: 'list', listId: list.id })}
          className="self-start text-sm text-teal-800 underline underline-offset-2"
        >
          ‹ {list.name}
        </a>
        {status}
        <p className="text-sm text-slate-600">
          Campi in più per le voci di “{list.name}” (per esempio Marca o
          Negozio): li trovi modificando una voce.
        </p>
        {state.fields === null ? (
          <ShoppingLoading state={state} />
        ) : (
          <OnlineOnly what="modificare i campi">
            <FieldsEditor
              householdId={householdId}
              owner={{ listId: list.id }}
              fields={fields}
              valuesOf="nelle voci"
              apply={apply}
              reload={shopping.reload}
            />
          </OnlineOnly>
        )}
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
        fields={fields}
        apply={apply}
        actions={actions}
      />
    </div>
  )
}

/** Settings → Categorie: the categories of the house, kept up to date. */
export function CategoriesSection({ userId, householdId }: SectionProps) {
  const shopping = useShopping(userId, householdId, null)
  const { state, apply, reload } = shopping
  return (
    <ShoppingUser value={userId}>
      <div className="flex flex-col gap-4">
        <Status shopping={shopping} />
        {state.categories === null ? (
          <ShoppingLoading state={state} />
        ) : (
          <OnlineOnly what="modificare le categorie">
            <CategoriesScreen
              householdId={householdId}
              categories={state.categories}
              apply={apply}
              reload={reload}
            />
          </OnlineOnly>
        )}
      </div>
    </ShoppingUser>
  )
}

/** Settings → Prodotti frequenti: the catalog, kept up to date. */
export function ProductsSection({ userId, householdId }: SectionProps) {
  const shopping = useShopping(userId, householdId, null)
  const { state, apply } = shopping
  return (
    <ShoppingUser value={userId}>
      <div className="flex flex-col gap-4">
        <Status shopping={shopping} />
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
  const shopping = useShopping(userId, householdId, null)
  const { state, apply } = shopping
  return (
    <ShoppingUser value={userId}>
      <div className="flex flex-col gap-4">
        <Status shopping={shopping} />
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
