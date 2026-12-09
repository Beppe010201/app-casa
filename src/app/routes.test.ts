import { describe, expect, it } from 'vitest'
import {
  HOME_ROUTE,
  hashOf,
  parseHash,
  sectionOf,
  titleOf,
  type Route,
} from './routes.ts'

const LIST = '44444444-4444-4444-8444-444444444444'

const ALL_ROUTES: Route[] = [
  { name: 'lists' },
  { name: 'list', listId: LIST },
  { name: 'settings' },
  { name: 'profile' },
  { name: 'house' },
  { name: 'invite' },
  { name: 'categories' },
  { name: 'products' },
  { name: 'templates' },
]

describe('parseHash', () => {
  it.each<[string, Route]>([
    ['', HOME_ROUTE],
    ['#', HOME_ROUTE],
    ['#/', HOME_ROUTE],
    ['#/spesa', { name: 'lists' }],
    ['#/spesa/', { name: 'lists' }],
    [`#/spesa/${LIST}`, { name: 'list', listId: LIST }],
    [`#/spesa/${LIST.toUpperCase()}`, { name: 'list', listId: LIST }],
    ['#/impostazioni', { name: 'settings' }],
    ['#/impostazioni/profilo', { name: 'profile' }],
    ['#/impostazioni/casa', { name: 'house' }],
    ['#/impostazioni/invita', { name: 'invite' }],
    ['#/impostazioni/categorie', { name: 'categories' }],
    ['#/impostazioni/prodotti', { name: 'products' }],
    ['#/impostazioni/modelli', { name: 'templates' }],
  ])('%s', (hash, route) => {
    expect(parseHash(hash)).toEqual(route)
  })

  it('anything unknown or malformed opens the home screen', () => {
    for (const hash of [
      '#/boh',
      '#/spesa/123',
      `#/spesa/${LIST}/altro`,
      '#/impostazioni/boh',
      '#/impostazioni/toString',
      '#/impostazioni/casa/x',
      '#/casa',
      '#/spesa/<script>',
    ]) {
      expect(parseHash(hash)).toEqual(HOME_ROUTE)
    }
  })
})

describe('hashOf, sectionOf, titleOf', () => {
  it('hashOf is the inverse of parseHash', () => {
    for (const route of ALL_ROUTES) {
      expect(parseHash(hashOf(route))).toEqual(route)
    }
  })

  it('each page belongs to a section and has a title', () => {
    expect(ALL_ROUTES.map(sectionOf)).toEqual([
      'shopping',
      'shopping',
      'settings',
      'settings',
      'settings',
      'settings',
      'settings',
      'settings',
      'settings',
    ])
    expect(ALL_ROUTES.map(titleOf)).toEqual([
      'Spesa',
      'Spesa',
      'Impostazioni',
      'Profilo',
      'Casa',
      'Invita',
      'Categorie',
      'Prodotti frequenti',
      'Modelli',
    ])
  })
})
