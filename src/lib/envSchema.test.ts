import { describe, expect, it } from 'vitest'
import {
  assertNoSecretKeys,
  ConfigError,
  isSecretKey,
  parseEnv,
} from './envSchema.ts'

// All values are fake
const URL_OK = 'https://example.supabase.co'
const KEY_OK = 'sb_publishable_test'
const SECRET = 'sb_secret_test'

function legacyKey(role: string): string {
  return `header.${btoa(JSON.stringify({ role })).replaceAll('=', '')}.signature`
}

function env(url: unknown, key: unknown) {
  return { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key }
}

describe('parseEnv', () => {
  it('accepts a project URL and a publishable key', () => {
    expect(parseEnv(env(URL_OK, KEY_OK))).toEqual(env(URL_OK, KEY_OK))
  })

  it('accepts a legacy anon key', () => {
    expect(() => parseEnv(env(URL_OK, legacyKey('anon')))).not.toThrow()
  })

  it('trims spaces around the values', () => {
    expect(parseEnv(env(` ${URL_OK} `, ` ${KEY_OK} `))).toEqual(
      env(URL_OK, KEY_OK),
    )
  })

  it('reports every missing variable by name', () => {
    for (const raw of [{}, env('', ''), env('  ', '  ')]) {
      expect(() => parseEnv(raw)).toThrow('VITE_SUPABASE_URL: manca')
      expect(() => parseEnv(raw)).toThrow(
        'VITE_SUPABASE_PUBLISHABLE_KEY: manca',
      )
    }
  })

  it.each([
    'example.supabase.co',
    'http://example.supabase.co',
    `${URL_OK}/rest/v1/`,
    `${URL_OK}?a=1`,
    `${URL_OK}#a`,
    'https://user@example.supabase.co',
  ])('rejects the URL %s', (url) => {
    expect(() => parseEnv(env(url, KEY_OK))).toThrow(ConfigError)
  })

  it.each(['abc', 'sb_publishable_', legacyKey('authenticated')])(
    'rejects the key %s',
    (key) => {
      expect(() => parseEnv(env(URL_OK, key))).toThrow(
        'deve essere la chiave pubblica',
      )
    },
  )

  it.each([SECRET, ` ${SECRET}`, legacyKey('service_role')])(
    'rejects the secret key %s without showing it',
    (key) => {
      let message = ''
      try {
        parseEnv(env(URL_OK, key))
      } catch (error) {
        message = (error as Error).message
      }
      expect(message).toContain('SEGRETA')
      expect(message).not.toContain(key.trim())
    },
  )
})

describe('isSecretKey', () => {
  it('recognizes secret keys only', () => {
    expect(isSecretKey(SECRET)).toBe(true)
    expect(isSecretKey(legacyKey('service_role'))).toBe(true)
    expect(isSecretKey(KEY_OK)).toBe(false)
    expect(isSecretKey(legacyKey('anon'))).toBe(false)
    expect(isSecretKey('a.not-json.b')).toBe(false)
  })
})

describe('assertNoSecretKeys', () => {
  it('names the offending variable without showing the key', () => {
    expect(() => assertNoSecretKeys({ VITE_OTHER: SECRET })).toThrow(
      /^VITE_OTHER contiene una chiave SEGRETA(?!.*sb_secret_)/,
    )
  })

  it('accepts harmless values', () => {
    expect(() => assertNoSecretKeys({ VITE_A: KEY_OK })).not.toThrow()
  })
})
