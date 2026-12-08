// How a shopping list is shown: one group per category, in the order chosen by
// the household; inside each group the items still to buy first, then the
// checked ones (the last checked at the very bottom). "Senza categoria" last.

export interface CategoryLike {
  id: string
  name: string
  position: number
}

export interface ItemLike {
  id: string
  name: string
  categoryId: string | null
  checked: boolean
  checkedAt: string | null
  position: number
  createdAt: string
}

export interface ItemGroup<I extends ItemLike, C extends CategoryLike> {
  /** null = "Senza categoria" (no category, or a category just deleted). */
  category: C | null
  items: I[]
  checkedCount: number
}

const collator = new Intl.Collator('it', { sensitivity: 'base', numeric: true })

/** Categories in the household's order (same position: alphabetical). */
export function sortCategories<C extends CategoryLike>(
  categories: readonly C[],
): C[] {
  return [...categories].sort(
    (a, b) => a.position - b.position || collator.compare(a.name, b.name),
  )
}

/** Items to buy first (in insertion order), then checked ones (in checking order). */
export function sortItems<I extends ItemLike>(items: readonly I[]): I[] {
  return [...items].sort((a, b) => {
    if (a.checked !== b.checked) return a.checked ? 1 : -1
    if (a.checked && b.checked) {
      const byTime = (a.checkedAt ?? '').localeCompare(b.checkedAt ?? '')
      if (byTime !== 0) return byTime
    }
    return (
      a.position - b.position ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id)
    )
  })
}

/** Groups the items of a list; categories without items are left out. */
export function groupItems<I extends ItemLike, C extends CategoryLike>(
  items: readonly I[],
  categories: readonly C[],
): ItemGroup<I, C>[] {
  const known = new Set(categories.map((c) => c.id))
  const byCategory = new Map<string | null, I[]>()
  for (const item of items) {
    const key =
      item.categoryId !== null && known.has(item.categoryId)
        ? item.categoryId
        : null
    const bucket = byCategory.get(key)
    if (bucket) bucket.push(item)
    else byCategory.set(key, [item])
  }

  const groups: ItemGroup<I, C>[] = []
  const add = (category: C | null, bucket: I[] | undefined) => {
    if (!bucket) return
    const sorted = sortItems(bucket)
    groups.push({
      category,
      items: sorted,
      checkedCount: sorted.filter((item) => item.checked).length,
    })
  }
  for (const category of sortCategories(categories))
    add(category, byCategory.get(category.id))
  add(null, byCategory.get(null))
  return groups
}

/** Ids of the checked items: what "Togli i presi" removes. */
export function checkedItemIds(items: readonly ItemLike[]): string[] {
  return items.filter((item) => item.checked).map((item) => item.id)
}
