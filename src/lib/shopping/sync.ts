// Applies a change (from realtime or from our own save) to rows already on
// screen. An older version never replaces a newer one: events can arrive after
// the answer of our own save, or after a fresh read.

export interface VersionedRow {
  id: string
  /** ISO text in UTC: comparable as text. */
  updatedAt: string
}

export type RowChange<R> =
  { kind: 'upsert'; row: R } | { kind: 'delete'; id: string }

/**
 * A fresh read replaces the rows on screen (so rows deleted meanwhile go
 * away), but a row changed on screen after the read started keeps its newer
 * version.
 */
export function mergeSnapshot<R extends VersionedRow>(
  current: readonly R[] | null,
  loaded: readonly R[],
): R[] {
  if (current === null) return [...loaded]
  const byId = new Map(current.map((row) => [row.id, row]))
  return loaded.map((row) => {
    const mine = byId.get(row.id)
    return mine && mine.updatedAt > row.updatedAt ? mine : row
  })
}

export function applyRowChange<R extends VersionedRow>(
  rows: readonly R[],
  change: RowChange<R>,
): R[] {
  if (change.kind === 'delete') {
    const index = rows.findIndex((row) => row.id === change.id)
    return index === -1 ? [...rows] : rows.filter((row) => row.id !== change.id)
  }
  const index = rows.findIndex((row) => row.id === change.row.id)
  if (index === -1) return [...rows, change.row]
  if (rows[index]!.updatedAt > change.row.updatedAt) return [...rows]
  const next = [...rows]
  next[index] = change.row
  return next
}
