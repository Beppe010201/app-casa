import { describe, expect, it } from 'vitest'
import {
  checkedItemIds,
  groupItems,
  sortCategories,
  sortItems,
  type CategoryLike,
  type ItemLike,
} from './grouping.ts'

const cat = (id: string, name: string, position: number): CategoryLike => ({
  id,
  name,
  position,
})

let seq = 0
function item(name: string, over: Partial<ItemLike> = {}): ItemLike {
  seq += 1
  return {
    id: `i${String(seq).padStart(3, '0')}`,
    name,
    categoryId: null,
    checked: false,
    checkedAt: null,
    position: 0,
    createdAt: `2026-12-08T10:00:${String(seq).padStart(2, '0')}Z`,
    ...over,
  }
}

const FRUTTA = cat('c-frutta', 'Frutta e verdura', 0)
const PANE = cat('c-pane', 'Pane', 1)
const CASA = cat('c-casa', 'Casa e igiene', 9)

describe('sortCategories', () => {
  it('follows the chosen order, then the name', () => {
    const b = cat('b', 'Bevande', 2)
    const a = cat('a', 'Altro', 2)
    expect(sortCategories([CASA, b, PANE, a, FRUTTA]).map((c) => c.id)).toEqual(
      ['c-frutta', 'c-pane', 'a', 'b', 'c-casa'],
    )
  })
})

describe('sortItems', () => {
  it('puts checked items at the bottom, the last checked last', () => {
    const latte = item('Latte')
    const uova = item('Uova', {
      checked: true,
      checkedAt: '2026-12-08T11:05:00Z',
    })
    const burro = item('Burro')
    const yogurt = item('Yogurt', {
      checked: true,
      checkedAt: '2026-12-08T11:01:00Z',
    })
    expect(sortItems([uova, latte, yogurt, burro]).map((i) => i.name)).toEqual([
      'Latte',
      'Burro',
      'Yogurt',
      'Uova',
    ])
  })

  it('keeps items to buy in insertion order (position, then creation time)', () => {
    const first = item('Primo')
    const second = item('Secondo')
    const third = item('Terzo')
    expect(sortItems([second, third, first]).map((i) => i.name)).toEqual([
      'Primo',
      'Secondo',
      'Terzo',
    ])
    const top = item('In cima', { position: 0 })
    const low = item('In fondo', { position: 5 })
    expect(sortItems([low, top]).map((i) => i.name)).toEqual([
      'In cima',
      'In fondo',
    ])
  })

  it('does not change the array it receives', () => {
    const items = [item('B', { checked: true, checkedAt: 'x' }), item('A')]
    const copy = [...items]
    sortItems(items)
    expect(items).toEqual(copy)
  })
})

describe('groupItems', () => {
  it('groups by category in the chosen order and leaves empty categories out', () => {
    const items = [
      item('Detersivo', { categoryId: 'c-casa' }),
      item('Mele', { categoryId: 'c-frutta' }),
      item('Pane integrale', { categoryId: 'c-pane' }),
      item('Pere', { categoryId: 'c-frutta' }),
    ]
    const groups = groupItems(items, [
      CASA,
      PANE,
      FRUTTA,
      cat('c-pesce', 'Pesce', 3),
    ])
    expect(groups.map((g) => g.category?.name)).toEqual([
      'Frutta e verdura',
      'Pane',
      'Casa e igiene',
    ])
    expect(groups[0]!.items.map((i) => i.name)).toEqual(['Mele', 'Pere'])
  })

  it('a checked item goes to the bottom of its own category', () => {
    const mele = item('Mele', {
      categoryId: 'c-frutta',
      checked: true,
      checkedAt: '2026-12-08T11:00:00Z',
    })
    const pere = item('Pere', { categoryId: 'c-frutta' })
    const pane = item('Pane', { categoryId: 'c-pane' })
    const groups = groupItems([mele, pane, pere], [FRUTTA, PANE])
    expect(groups.map((g) => g.items.map((i) => i.name))).toEqual([
      ['Pere', 'Mele'],
      ['Pane'],
    ])
    expect(groups.map((g) => g.checkedCount)).toEqual([1, 0])
  })

  it('"Senza categoria" comes last, also for a category just deleted', () => {
    const groups = groupItems(
      [
        item('Senza', { categoryId: null }),
        item('Orfana', { categoryId: 'c-cancellata' }),
        item('Mele', { categoryId: 'c-frutta' }),
      ],
      [FRUTTA],
    )
    expect(groups.map((g) => g.category?.id ?? null)).toEqual([
      'c-frutta',
      null,
    ])
    expect(groups[1]!.items.map((i) => i.name)).toEqual(['Senza', 'Orfana'])
  })

  it('an empty list has no groups', () => {
    expect(groupItems([], [FRUTTA, PANE])).toEqual([])
  })
})

describe('checkedItemIds', () => {
  it('returns only the checked items ("Togli i presi")', () => {
    const a = item('A', { checked: true, checkedAt: 't' })
    const b = item('B')
    const c = item('C', { checked: true, checkedAt: 't' })
    expect(checkedItemIds([a, b, c])).toEqual([a.id, c.id])
  })
})
