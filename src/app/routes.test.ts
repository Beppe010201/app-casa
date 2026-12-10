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
const EVENT = '55555555-5555-4555-8555-555555555555'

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
  { name: 'calendars' },
  { name: 'calendar', view: 'agenda', date: null },
  { name: 'calendar', view: 'month', date: '2027-01-15' },
  { name: 'calendar', view: 'week', date: null },
  { name: 'event', eventId: EVENT, key: null },
  { name: 'event', eventId: EVENT, key: '2027-01-11' },
  { name: 'newEvent', date: null },
  { name: 'newEvent', date: '2027-01-15' },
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
    ['#/impostazioni/calendari', { name: 'calendars' }],
    ['#/calendari', { name: 'calendar', view: 'agenda', date: null }],
    ['#/calendari/mese', { name: 'calendar', view: 'month', date: null }],
    [
      '#/calendari/settimana/2027-03-28',
      { name: 'calendar', view: 'week', date: '2027-03-28' },
    ],
    [
      `#/calendari/evento/${EVENT}/2027-01-11`,
      { name: 'event', eventId: EVENT, key: '2027-01-11' },
    ],
    ['#/calendari/nuovo', { name: 'newEvent', date: null }],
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
      '#/calendari/anno',
      '#/calendari/mese/2027-02-30',
      '#/calendari/mese/2027-01-01/x',
      '#/calendari/evento/123',
      `#/calendari/evento/${EVENT}/ieri`,
      '#/calendari/nuovo/domani',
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
      'settings',
      'calendar',
      'calendar',
      'calendar',
      'calendar',
      'calendar',
      'calendar',
      'calendar',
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
      'Calendari',
      'Calendari',
      'Calendari',
      'Calendari',
      'Evento',
      'Evento',
      'Nuovo evento',
      'Nuovo evento',
    ])
  })
})
