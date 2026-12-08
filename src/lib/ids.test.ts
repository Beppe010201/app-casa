// Direct crypto.randomUUID elsewhere is refused by the lint
// (no-restricted-properties in .oxlintrc.json).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { newId, uuidFromBytes } from './ids.ts'

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** A browser page opened over plain HTTP: getRandomValues, no randomUUID. */
function insecureContext() {
  const real = globalThis.crypto
  vi.stubGlobal('crypto', {
    getRandomValues: real.getRandomValues.bind(real),
  })
}

describe('uuidFromBytes', () => {
  it('sets version 4 and the variant, keeps the other bits', () => {
    expect(uuidFromBytes(new Uint8Array(16).fill(0xff))).toBe(
      'ffffffff-ffff-4fff-bfff-ffffffffffff',
    )
    expect(uuidFromBytes(new Uint8Array(16))).toBe(
      '00000000-0000-4000-8000-000000000000',
    )
  })

  it('needs exactly 16 bytes', () => {
    expect(() => uuidFromBytes(new Uint8Array(15))).toThrow()
  })
})

describe('newId', () => {
  it('uses crypto.randomUUID when the browser has it', () => {
    const spy = vi.spyOn(globalThis.crypto, 'randomUUID')
    expect(newId()).toMatch(UUID_V4)
    expect(spy).toHaveBeenCalledOnce()
  })

  it('works without randomUUID (plain HTTP), with random bytes', () => {
    insecureContext()
    expect(typeof (globalThis.crypto as Crypto).randomUUID).toBe('undefined')
    const ids = new Set(Array.from({ length: 1000 }, () => newId()))
    expect(ids.size).toBe(1000)
    for (const id of ids) expect(id).toMatch(UUID_V4)
  })

  it('stops with an error when there is no secure random generator', () => {
    vi.stubGlobal('crypto', undefined)
    expect(() => newId()).toThrow('No secure random generator')
  })
})
