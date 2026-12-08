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
