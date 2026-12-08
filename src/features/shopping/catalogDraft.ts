// What to add when a name is typed or a suggestion is chosen: a product already
// in the catalog brings its usual category, quantity and unit (those of the
// last time).

import type { Product } from '@/data/types.ts'
import { productKey } from '@/lib/shopping/suggestions.ts'

export interface ItemDraft {
  name: string
  quantity: number | null
  unit: string | null
  categoryId: string | null
  note: string | null
}

/** The item for a catalog product; a deleted category is left out. */
export function draftFromProduct(
  product: Product,
  categoryIds: ReadonlySet<string>,
): ItemDraft {
  return {
    name: product.name,
    quantity: product.defaultQuantity,
    unit: product.defaultUnit,
    categoryId:
      product.categoryId && categoryIds.has(product.categoryId)
        ? product.categoryId
        : null,
    note: null,
  }
}

/**
 * The item for a typed name (already checked): if the catalog has the same
 * product (any case, any spaces) its usual values are used, otherwise only the
 * name.
 */
export function draftFromName(
  name: string,
  products: readonly Product[],
  categoryIds: ReadonlySet<string>,
): ItemDraft {
  const key = productKey(name)
  const known = products.find((product) => productKey(product.name) === key)
  return known
    ? draftFromProduct(known, categoryIds)
    : { name, quantity: null, unit: null, categoryId: null, note: null }
}
