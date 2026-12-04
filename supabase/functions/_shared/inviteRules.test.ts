import { describe, expect, it } from 'vitest'
import {
  INVITE_CODE_ALPHABET,
  isWellFormedInviteCode,
  normalizeInviteCode,
} from './inviteRules.ts'

describe('invite code alphabet', () => {
  it('has 32 distinct symbols without look-alikes', () => {
    expect(new Set(INVITE_CODE_ALPHABET).size).toBe(32)
    expect(INVITE_CODE_ALPHABET.length).toBe(32)
    for (const char of 'IO01') expect(INVITE_CODE_ALPHABET).not.toContain(char)
  })
})

describe('normalizeInviteCode', () => {
  it.each([
    ['ABCD-EFGH-JK23', 'ABCDEFGHJK23'],
    ['abcd efgh jk23', 'ABCDEFGHJK23'],
    [' abcd-EFGH - jk23 ', 'ABCDEFGHJK23'],
    // Non-ASCII letters are dropped before upper-casing, as in the database
    ['ßABCD', 'ABCD'],
  ])('%s -> %s', (raw, expected) => {
    expect(normalizeInviteCode(raw)).toBe(expected)
  })
})

describe('isWellFormedInviteCode', () => {
  it('accepts a code made of alphabet symbols', () => {
    expect(isWellFormedInviteCode('ABCDEFGHJK23')).toBe(true)
  })

  it.each([
    '',
    'ABCDEFGHJK2',
    'ABCDEFGHJK234',
    'ABCDEFGHJK21',
    'OBCDEFGHJK23',
    'abcdefghjk23',
  ])('refuses %s', (code) => {
    expect(isWellFormedInviteCode(code)).toBe(false)
  })
})
