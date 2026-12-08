import { describe, expect, it } from 'vitest'
import { applyRowChange, mergeSnapshot } from './sync.ts'

const row = (id: string, updatedAt: string, name = id) => ({
  id,
  updatedAt,
  name,
})

const A = row('a', '2026-12-08T10:00:00.000Z', 'Latte')
const B = row('b', '2026-12-08T10:00:00.000Z', 'Pane')

describe('applyRowChange', () => {
  it('adds a new row at the end', () => {
    expect(applyRowChange([A], { kind: 'upsert', row: B })).toEqual([A, B])
  })

  it('replaces a row with a newer version, in the same place', () => {
    const newer = row('a', '2026-12-08T10:00:05.000Z', 'Latte intero')
    expect(applyRowChange([A, B], { kind: 'upsert', row: newer })).toEqual([
      newer,
      B,
    ])
  })

  it('keeps the newer row when an older version arrives late', () => {
    const newer = row('a', '2026-12-08T10:00:05.000Z', 'Latte intero')
    expect(applyRowChange([newer], { kind: 'upsert', row: A })).toEqual([newer])
  })

  it('the same version arriving twice changes nothing', () => {
    expect(applyRowChange([A], { kind: 'upsert', row: { ...A } })).toEqual([A])
  })

  it('removes a deleted row and ignores unknown ids', () => {
    expect(applyRowChange([A, B], { kind: 'delete', id: 'a' })).toEqual([B])
    expect(applyRowChange([A, B], { kind: 'delete', id: 'zzz' })).toEqual([
      A,
      B,
    ])
  })

  it('never changes the array it receives', () => {
    const rows = [A]
    applyRowChange(rows, { kind: 'upsert', row: B })
    applyRowChange(rows, { kind: 'delete', id: 'a' })
    expect(rows).toEqual([A])
  })
})

describe('mergeSnapshot', () => {
  it('the first read is taken as it is', () => {
    expect(mergeSnapshot(null, [A, B])).toEqual([A, B])
  })

  it('rows missing from the read go away, new ones appear', () => {
    const C = row('c', '2026-12-08T10:00:00.000Z')
    expect(mergeSnapshot([A, B], [B, C])).toEqual([B, C])
  })

  it('a row changed on screen after the read started keeps its newer version', () => {
    const newer = row('a', '2026-12-08T10:00:05.000Z', 'Latte intero')
    expect(mergeSnapshot([newer, B], [A, B])).toEqual([newer, B])
  })

  it('a newer read replaces older rows on screen', () => {
    const newer = row('a', '2026-12-08T10:00:05.000Z', 'Latte intero')
    expect(mergeSnapshot([A], [newer])).toEqual([newer])
  })
})
