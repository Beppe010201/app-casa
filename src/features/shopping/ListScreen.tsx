import { useState } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { hashOf } from '@/app/routes.ts'
import { listItemsRepo } from '@/data/listItemsRepo.ts'
import type { ShoppingChange } from '@/data/shoppingRealtime.ts'
import type {
  ListItem,
  Product,
  ShoppingCategory,
  ShoppingList,
} from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import {
  checkedItemIds,
  groupItems,
  sortCategories,
} from '@/lib/shopping/grouping.ts'
import { AddItemForm } from './AddItemForm.tsx'
import { categoryBackground } from './categoryColors.ts'
import { ItemEditor } from './ItemEditor.tsx'
import { ItemRow } from './ItemRow.tsx'
import { ListSettings } from './ListSettings.tsx'

interface ListScreenProps {
  householdId: string
  list: ShoppingList
  categories: ShoppingCategory[]
  /** Catalog, for the suggestions. */
  products: Product[]
  /** null while being read. */
  items: ListItem[] | null
  apply: (change: ShoppingChange) => void
  reload: () => void
}

export function ListScreen({
  householdId,
  list,
  categories,
  products,
  items,
  apply,
  reload,
}: ListScreenProps) {
  const [failure, setFailure] = useState<string>()
  const [editingId, setEditingId] = useState<string>()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [clearing, setClearing] = useState(false)

  const ordered = sortCategories(categories)
  const groups = items ? groupItems(items, ordered) : []
  const checkedIds = items ? checkedItemIds(items) : []

  async function toggle(item: ListItem) {
    setFailure(undefined)
    const checked = !item.checked
    // Shown at once; the answer of the database (who, when) replaces it
    apply({
      table: 'items',
      kind: 'upsert',
      row: {
        ...item,
        checked,
        checkedAt: checked ? new Date().toISOString() : null,
      },
    })
    try {
      const saved = await listItemsRepo.setChecked(item.id, checked)
      apply({ table: 'items', kind: 'upsert', row: saved })
    } catch (caught) {
      setFailure(errorMessage(caught))
      reload()
    }
  }

  async function clearChecked() {
    setFailure(undefined)
    setClearing(true)
    try {
      await listItemsRepo.removeChecked(list.id, checkedIds)
      setConfirmClear(false)
    } catch (caught) {
      setFailure(errorMessage(caught))
    } finally {
      setClearing(false)
      // Exactly what is left: items checked meanwhile elsewhere stay
      reload()
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <a
        href={hashOf({ name: 'lists' })}
        className="self-start text-sm text-teal-800 underline underline-offset-2"
      >
        ‹ Tutte le liste
      </a>

      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="min-w-0 flex-[1_1_10rem] text-xl font-semibold wrap-break-word">
          {list.name}
          {list.archived && (
            <span className="ml-2 text-sm font-normal text-slate-500">
              (archiviata)
            </span>
          )}
        </h2>
        {!settingsOpen && (
          <Button
            variant="secondary"
            className="shrink-0"
            onClick={() => setSettingsOpen(true)}
          >
            Gestisci
          </Button>
        )}
      </div>

      {settingsOpen && (
        <ListSettings
          householdId={householdId}
          list={list}
          items={items ?? []}
          categories={categories}
          apply={apply}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      <AddItemForm
        householdId={householdId}
        listId={list.id}
        items={items ?? []}
        products={products}
        categories={categories}
        apply={apply}
      />

      {failure && <Notice kind="error">{failure}</Notice>}

      {items === null ? (
        <p role="status" className="text-slate-500">
          Caricamento…
        </p>
      ) : items.length === 0 ? (
        <p className="text-slate-600">La lista è vuota.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map((group) => {
            const title = group.category?.name ?? 'Senza categoria'
            return (
              <section
                key={group.category?.id ?? 'none'}
                aria-label={title}
                className="flex flex-col gap-1"
              >
                <h3 className="flex flex-wrap items-center gap-x-2 border-b border-slate-200 pb-1 font-medium">
                  <span
                    aria-hidden="true"
                    className={`size-3 shrink-0 rounded-full ${categoryBackground(group.category?.color ?? null)}`}
                  />
                  {group.category && (
                    <span aria-hidden="true">{group.category.icon}</span>
                  )}
                  <span className="min-w-0 flex-[1_1_6rem] wrap-break-word">
                    {title}
                  </span>
                  <span className="ml-auto text-sm font-normal text-slate-500">
                    {group.checkedCount}/{group.items.length}
                  </span>
                </h3>
                <ul className="flex flex-col">
                  {group.items.map((item) => (
                    <li key={item.id}>
                      {editingId === item.id ? (
                        <ItemEditor
                          item={item}
                          categories={ordered}
                          apply={apply}
                          onClose={() => setEditingId(undefined)}
                        />
                      ) : (
                        <ItemRow
                          item={item}
                          onToggle={() => void toggle(item)}
                          onEdit={() => setEditingId(item.id)}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      )}

      {checkedIds.length > 0 &&
        (confirmClear ? (
          <div
            role="group"
            aria-label="Conferma: togli i presi"
            className="flex flex-col gap-3 rounded-lg bg-amber-50 p-3 ring-1 ring-amber-200"
          >
            <p className="text-sm text-amber-950">
              {checkedIds.length === 1
                ? 'Eliminare la voce presa?'
                : `Eliminare le ${checkedIds.length} voci prese?`}{' '}
              I suggerimenti dei prodotti restano.
            </p>
            <div className="flex gap-2">
              <Button
                variant="danger"
                busy={clearing}
                onClick={() => void clearChecked()}
              >
                Sì, togli
              </Button>
              <Button
                variant="secondary"
                disabled={clearing}
                onClick={() => setConfirmClear(false)}
              >
                No
              </Button>
            </div>
          </div>
        ) : (
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => setConfirmClear(true)}
          >
            {`Togli i presi (${checkedIds.length})`}
          </Button>
        ))}
    </div>
  )
}
