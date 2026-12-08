import { describe, expect, it } from 'vitest'
import type { Product } from '@/data/types.ts'
import { draftFromName, draftFromProduct } from './catalogDraft.ts'

const T = '2026-12-08T10:00:00.000Z'
const MILK: Product = {
  id: 'p1',
  name: 'Latte intero',
  categoryId: 'dairy',
  defaultQuantity: 2,
  defaultUnit: 'l',
  useCount: 5,
  lastUsedAt: T,
  updatedAt: T,
}
const CATEGORIES = new Set(['dairy', 'bread'])

describe('draftFromProduct', () => {
  it('brings the usual category, quantity and unit', () => {
    expect(draftFromProduct(MILK, CATEGORIES)).toEqual({
      name: 'Latte intero',
      quantity: 2,
      unit: 'l',
      categoryId: 'dairy',
      note: null,
    })
  })

  it('leaves out a category that no longer exists', () => {
    expect(draftFromProduct(MILK, new Set(['bread'])).categoryId).toBeNull()
  })
})

describe('draftFromName', () => {
  it('a name already in the catalog, in any case and spacing, uses its values', () => {
    expect(draftFromName('latte   INTERO', [MILK], CATEGORIES)).toEqual(
      draftFromProduct(MILK, CATEGORIES),
    )
  })

  it('a new name brings only itself', () => {
    expect(draftFromName('Sale grosso', [MILK], CATEGORIES)).toEqual({
      name: 'Sale grosso',
      quantity: null,
      unit: null,
      categoryId: null,
      note: null,
    })
  })
})
