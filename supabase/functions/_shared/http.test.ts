import { describe, expect, it } from 'vitest'
import {
  isAllowedOrigin,
  parseAllowedOrigins,
  parseKeyDictionary,
  sameKey,
} from './http.ts'

const allowed = parseAllowedOrigins(
  ' http://localhost:5173 , https://*.example.pages.dev,,',
)

describe('parseAllowedOrigins', () => {
  it('splits, trims and drops empty entries', () => {
    expect(allowed).toEqual([
      'http://localhost:5173',
      'https://*.example.pages.dev',
    ])
    expect(parseAllowedOrigins(undefined)).toEqual([])
  })
})

describe('isAllowedOrigin', () => {
  it.each([
    'http://localhost:5173',
    'https://abc123.example.pages.dev',
    'https://feature-x.example.pages.dev',
  ])('allows %s', (origin) => {
    expect(isAllowedOrigin(origin, allowed)).toBe(true)
  })

  it.each([
    null,
    '',
    'null',
    'http://localhost:5174',
    'http://localhost:5173/',
    'https://localhost:5173',
    'https://example.pages.dev',
    'https://a.b.example.pages.dev',
    'https://evilexample.pages.dev',
    'https://abc.example.pages.dev.evil.com',
    'http://abc.example.pages.dev',
    'https://abc.example.pages.dev:8443',
  ])('refuses %s', (origin) => {
    expect(isAllowedOrigin(origin, allowed)).toBe(false)
  })

  it('refuses everything when nothing is configured', () => {
    expect(isAllowedOrigin('http://localhost:5173', [])).toBe(false)
  })
})

describe('parseKeyDictionary', () => {
  it('reads a JSON object of named keys', () => {
    expect(parseKeyDictionary('{"default":"sb_secret_x"}')).toEqual({
      default: 'sb_secret_x',
    })
  })

  it.each([undefined, '', 'not json', '[]', '{"default":1}', '{"default":""}'])(
    'returns undefined for %s',
    (raw) => {
      expect(parseKeyDictionary(raw)).toBeUndefined()
    },
  )
})

describe('sameKey', () => {
  it('compares whole keys', () => {
    expect(sameKey('sb_publishable_abc', 'sb_publishable_abc')).toBe(true)
    expect(sameKey('sb_publishable_abc', 'sb_publishable_abd')).toBe(false)
    expect(sameKey('sb_publishable_abc', 'sb_publishable_ab')).toBe(false)
    expect(sameKey('', 'x')).toBe(false)
  })
})
