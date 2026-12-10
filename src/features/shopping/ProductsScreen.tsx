import { useState } from 'react'
import { Button } from '@/components/Button.tsx'
import { Notice } from '@/components/Notice.tsx'
import { OnlineOnly } from '@/components/OnlineOnly.tsx'
import { IconButton } from '@/components/IconButton.tsx'
import { PencilIcon } from '@/components/icons.tsx'
import { TextField } from '@/components/TextField.tsx'
import { productsRepo } from '@/data/productsRepo.ts'
import type { ShoppingChange } from '@/data/shoppingRealtime.ts'
import type { Product, ShoppingCategory } from '@/data/types.ts'
import { errorMessage } from '@/features/errorMessages.ts'
import { sortCategories } from '@/lib/shopping/grouping.ts'
import { formatAmount } from '@/lib/shopping/quantity.ts'
import { searchKey } from '@/lib/shopping/suggestions.ts'
import { ProductEditor } from './ProductEditor.tsx'

interface ProductsScreenProps {
  products: Product[]
  categories: ShoppingCategory[]
  apply: (change: ShoppingChange) => void
}

const collator = new Intl.Collator('it', { sensitivity: 'base', numeric: true })

/** Most used first, then alphabetical. */
function sortProducts(products: readonly Product[]): Product[] {
  return [...products].sort(
    (a, b) => b.useCount - a.useCount || collator.compare(a.name, b.name),
  )
}

const uses = (count: number) =>
  count === 1 ? 'usato 1 volta' : `usato ${count} volte`

/**
 * The catalog the suggestions come from: fix a product (e.g. a typo that keeps
 * coming back) or forget it. Lists are never touched.
 */
export function ProductsScreen({
  products,
  categories,
  apply,
}: ProductsScreenProps) {
  const [search, setSearch] = useState('')
  const [editingId, setEditingId] = useState<string>()
  const [forgetting, setForgetting] = useState<string>()
  const [failure, setFailure] = useState<string>()
  const [announcement, setAnnouncement] = useState('')

  const ordered = sortCategories(categories)
  const categoryById = new Map(categories.map((c) => [c.id, c]))
  const query = searchKey(search)
  const shown = sortProducts(products).filter(
    (product) => !query || searchKey(product.name).includes(query),
  )

  async function forget(product: Product) {
    setFailure(undefined)
    setForgetting(product.id)
    try {
      await productsRepo.remove(product.id)
      apply({ table: 'products', kind: 'delete', id: product.id })
      setAnnouncement(`${product.name} dimenticato: non verrà più suggerito`)
    } catch (caught) {
      setFailure(errorMessage(caught))
    } finally {
      setForgetting(undefined)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-slate-600">
        Sono i prodotti già usati nelle liste: da qui arrivano i suggerimenti,
        con la quantità e la categoria dell’ultima volta. Correggere o
        dimenticare un prodotto non tocca le liste.
      </p>

      <p role="status" className="sr-only">
        {announcement}
      </p>
      {failure && <Notice kind="error">{failure}</Notice>}

      {products.length === 0 ? (
        <p className="text-slate-600">
          Ancora nessun prodotto: compariranno qui dopo averli aggiunti a una
          lista.
        </p>
      ) : (
        <>
          <TextField
            label="Cerca"
            type="search"
            value={search}
            onChange={setSearch}
            autoComplete="off"
          />
          {shown.length === 0 && (
            <p className="text-slate-600">Nessun prodotto con questo nome.</p>
          )}
          <OnlineOnly what="correggere o dimenticare un prodotto">
            <ul className="flex flex-col gap-1">
              {shown.map((product) => {
                const category = product.categoryId
                  ? categoryById.get(product.categoryId)
                  : undefined
                const amount = formatAmount(
                  product.defaultQuantity,
                  product.defaultUnit,
                )
                return (
                  <li key={product.id}>
                    {editingId === product.id ? (
                      <ProductEditor
                        product={product}
                        products={products}
                        categories={ordered}
                        apply={apply}
                        onClose={() => setEditingId(undefined)}
                        onDone={setAnnouncement}
                      />
                    ) : (
                      <div className="flex flex-wrap items-center gap-x-1 rounded-lg px-2 py-1 hover:bg-slate-50">
                        {/* Name first; controls below when there is no room */}
                        <span className="flex min-w-0 flex-[1_1_9.5rem] flex-wrap items-center gap-x-2 py-1">
                          <span
                            aria-hidden="true"
                            className="w-6 shrink-0 text-center"
                          >
                            {category?.icon ?? ''}
                          </span>
                          <span className="flex min-w-0 flex-[1_1_6rem] flex-col">
                            <span className="wrap-break-word">
                              {product.name}
                              {amount && (
                                <span className="text-slate-600">{` · ${amount}`}</span>
                              )}
                            </span>
                            <span className="text-xs text-slate-500">
                              {category ? `${category.name} · ` : ''}
                              {uses(product.useCount)}
                            </span>
                          </span>
                        </span>
                        <span className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1">
                          <IconButton
                            label={`Modifica ${product.name}`}
                            icon={<PencilIcon />}
                            onClick={() => setEditingId(product.id)}
                          />
                          <Button
                            variant="danger"
                            className="px-3"
                            aria-label={`Dimentica ${product.name}`}
                            busy={forgetting === product.id}
                            onClick={() => void forget(product)}
                          >
                            Dimentica
                          </Button>
                        </span>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </OnlineOnly>
        </>
      )}
    </div>
  )
}
