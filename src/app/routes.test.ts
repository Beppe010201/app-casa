import { describe, expect, it } from 'vitest'
import { HOME_ROUTE, hashOf, parseHash, type Route } from './routes.ts'

const LIST = '44444444-4444-4444-8444-444444444444'

describe('parseHash', () => {
  it.each<[string, Route]>([
    ['', HOME_ROUTE],
    ['#', HOME_ROUTE],
    ['#/', HOME_ROUTE],
    ['#/spesa', { name: 'lists' }],
    ['#/spesa/', { name: 'lists' }],
    [`#/spesa/${LIST}`, { name: 'list', listId: LIST }],
    [`#/spesa/${LIST.toUpperCase()}`, { name: 'list', listId: LIST }],
    ['#/casa', { name: 'house' }],
    ['#/profilo', { name: 'profile' }],
    ['#/invita', { name: 'invite' }],
  ])('%s', (hash, route) => {
    expect(parseHash(hash)).toEqual(route)
  })

  it('anything unknown or malformed opens the home screen', () => {
    for (const hash of [
      '#/boh',
      '#/spesa/123',
      `#/spesa/${LIST}/altro`,
      '#/casa/x',
      '#/spesa/<script>',
    ]) {
      expect(parseHash(hash)).toEqual(HOME_ROUTE)
    }
  })
})

describe('hashOf', () => {
  it('is the inverse of parseHash', () => {
    const routes: Route[] = [
      { name: 'lists' },
      { name: 'list', listId: LIST },
      { name: 'house' },
      { name: 'profile' },
      { name: 'invite' },
    ]
    for (const route of routes) expect(parseHash(hashOf(route))).toEqual(route)
  })
})
