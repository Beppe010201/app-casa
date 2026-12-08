import { describe, expect, it } from 'vitest'
import { moveRow, nextPosition } from './ordering.ts'

const rows = (...positions: number[]) =>
  positions.map((position, i) => ({
    id: String.fromCharCode(97 + i),
    position,
  }))

describe('moveRow', () => {
  it('swaps with the row above and saves only the two that change', () => {
    expect(moveRow(rows(0, 1, 2, 3), 2, -1)).toEqual([
      { id: 'c', position: 1 },
      { id: 'b', position: 2 },
    ])
  })

  it('swaps with the row below', () => {
    expect(moveRow(rows(0, 1, 2), 0, 1)).toEqual([
      { id: 'b', position: 0 },
      { id: 'a', position: 1 },
    ])
  })

  it('numbers again rows with gaps or equal positions', () => {
    expect(moveRow(rows(0, 0, 5), 0, 1)).toEqual([
      { id: 'a', position: 1 },
      { id: 'c', position: 2 },
    ])
  })

  it('the first cannot go up, the last cannot go down', () => {
    expect(moveRow(rows(0, 1), 0, -1)).toBeNull()
    expect(moveRow(rows(0, 1), 1, 1)).toBeNull()
    expect(moveRow(rows(0, 1), 5, 1)).toBeNull()
  })
})

describe('nextPosition', () => {
  it('after all the others; 0 when empty', () => {
    expect(nextPosition(rows(0, 4, 2))).toBe(5)
    expect(nextPosition([])).toBe(0)
  })
})
