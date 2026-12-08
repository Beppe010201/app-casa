// Suggestions while typing, from the household's catalog of products already
// used. Case, accents and extra spaces do not matter ("pere" finds "Pére").

export interface ProductLike {
  id: string
  name: string
  useCount: number
  lastUsedAt: string | null
}

/** Same rule as the database's name_key: lowercase, single spaces. */
export function productKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase()
}

/** For searching only: also without accents. */
export function searchKey(text: string): string {
  return productKey(text.normalize('NFD').replace(/\p{Diacritic}/gu, ''))
}

const collator = new Intl.Collator('it', { sensitivity: 'base' })

/** 0: the name starts with the text; 1: a word starts with it; 2: it is inside. */
function matchRank(name: string, query: string): number | null {
  if (name.startsWith(query)) return 0
  if (name.split(/[\s'’-]+/).some((word) => word.startsWith(query))) return 1
  if (name.includes(query)) return 2
  return null
}

export interface SuggestOptions {
  limit?: number
  /** productKey of names to leave out (e.g. already in the list, still to buy). */
  exclude?: ReadonlySet<string>
}

/**
 * Products matching the typed text: best matches first, then the most used,
 * then the most recent. Nothing for an empty text.
 */
export function suggestProducts<P extends ProductLike>(
  products: readonly P[],
  typed: string,
  { limit = 8, exclude }: SuggestOptions = {},
): P[] {
  const query = searchKey(typed)
  if (query === '') return []
  const ranked: { product: P; rank: number }[] = []
  for (const product of products) {
    if (exclude?.has(productKey(product.name))) continue
    const rank = matchRank(searchKey(product.name), query)
    if (rank !== null) ranked.push({ product, rank })
  }
  ranked.sort(
    (a, b) =>
      a.rank - b.rank ||
      b.product.useCount - a.product.useCount ||
      (b.product.lastUsedAt ?? '').localeCompare(a.product.lastUsedAt ?? '') ||
      collator.compare(a.product.name, b.product.name),
  )
  return ranked.slice(0, limit).map((entry) => entry.product)
}
