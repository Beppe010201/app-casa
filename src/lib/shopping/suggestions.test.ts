import { describe, expect, it } from 'vitest'
import {
  productKey,
  searchKey,
  suggestProducts,
  type ProductLike,
} from './suggestions.ts'

function product(
  name: string,
  useCount = 1,
  lastUsedAt: string | null = null,
): ProductLike {
  return { id: name, name, useCount, lastUsedAt }
}

const names = (list: ProductLike[]) => list.map((p) => p.name)

describe('productKey and searchKey', () => {
  it('productKey matches the database rule (lowercase, single spaces)', () => {
    expect(productKey('  Latte   Intero ')).toBe('latte intero')
    expect(productKey('Caffè')).toBe('caffè')
  })

  it('searchKey also removes accents', () => {
    expect(searchKey('Caffè  Macinato')).toBe('caffe macinato')
    expect(searchKey('PÉRE')).toBe('pere')
  })
})

describe('suggestProducts', () => {
  const catalog = [
    product('Pere', 3),
    product('Peperoni', 5),
    product('Pepe nero', 1),
    product('Pane integrale', 9),
    product('Olio di semi', 2),
    product('Caffè', 4),
    product("Succo d'arancia", 1),
  ]

  it('nothing for an empty text', () => {
    expect(suggestProducts(catalog, '')).toEqual([])
    expect(suggestProducts(catalog, '   ')).toEqual([])
  })

  it('names that start with the text first, the most used first among them', () => {
    expect(names(suggestProducts(catalog, 'pe'))).toEqual([
      'Peperoni',
      'Pere',
      'Pepe nero',
    ])
  })

  it('then names with a word that starts with it, then names that contain it', () => {
    expect(names(suggestProducts(catalog, 'se'))).toEqual(['Olio di semi'])
    expect(names(suggestProducts(catalog, 'ar'))).toEqual(["Succo d'arancia"])
    expect(names(suggestProducts(catalog, 'eg'))).toEqual(['Pane integrale'])
    expect(names(suggestProducts(catalog, 'in'))).toEqual(['Pane integrale'])
  })

  it('ignores case and accents', () => {
    expect(names(suggestProducts(catalog, 'CAFFE'))).toEqual(['Caffè'])
    expect(names(suggestProducts(catalog, 'pére'))).toEqual(['Pere'])
  })

  it('with the same use, the most recent first', () => {
    const list = [
      product('Mele rosse', 2, '2026-11-01T10:00:00Z'),
      product('Mele verdi', 2, '2026-12-01T10:00:00Z'),
      product('Mele gialle', 2, null),
    ]
    expect(names(suggestProducts(list, 'mele'))).toEqual([
      'Mele verdi',
      'Mele rosse',
      'Mele gialle',
    ])
  })

  it('leaves out names already in the list and respects the limit', () => {
    const exclude = new Set([productKey('Peperoni')])
    expect(names(suggestProducts(catalog, 'pe', { exclude }))).toEqual([
      'Pere',
      'Pepe nero',
    ])
    expect(suggestProducts(catalog, 'pe', { limit: 1 })).toHaveLength(1)
  })
})
