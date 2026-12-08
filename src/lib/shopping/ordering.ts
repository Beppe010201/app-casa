// Order chosen with the ↑ ↓ buttons (categories now, lists and stores later).

export interface Positioned {
  id: string
  position: number
}

/**
 * Moves the row at `index` one step up (-1) or down (+1) and numbers all rows
 * 0, 1, 2… again. Returns only the rows whose position changes (what must be
 * saved), or null when the row cannot move that way.
 */
export function moveRow(
  ordered: readonly Positioned[],
  index: number,
  delta: -1 | 1,
): Positioned[] | null {
  const target = index + delta
  if (index < 0 || index >= ordered.length) return null
  if (target < 0 || target >= ordered.length) return null
  const next = [...ordered]
  ;[next[index], next[target]] = [next[target]!, next[index]!]
  return next
    .map((row, position) => ({ id: row.id, position }))
    .filter(
      (row) =>
        ordered.find((old) => old.id === row.id)!.position !== row.position,
    )
}

/** Position for a new row: after all the others. */
export function nextPosition(rows: readonly Positioned[]): number {
  return rows.reduce((max, row) => Math.max(max, row.position + 1), 0)
}
