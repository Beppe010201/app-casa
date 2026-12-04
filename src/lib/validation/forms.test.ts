import { describe, expect, it } from 'vitest'
import configText from '../../../supabase/config.jsonc?raw'
import { PASSWORD_MIN_LENGTH } from '@/lib/inviteRules.ts'
import {
  changePasswordSchema,
  displayNameSchema,
  householdNameSchema,
  redeemInviteSchema,
  signInSchema,
} from './forms.ts'

function firstError(result: {
  success: boolean
  error?: { issues: { message: string }[] }
}) {
  return result.success ? undefined : result.error?.issues[0]?.message
}

describe('shared rules', () => {
  it('uses the minimum password length of supabase/config.jsonc', () => {
    const match = /"minimum_password_length":\s*(\d+)/.exec(configText)
    expect(Number(match?.[1])).toBe(PASSWORD_MIN_LENGTH)
    expect(PASSWORD_MIN_LENGTH).toBe(6)
  })
})

describe('signInSchema', () => {
  it('normalizes the email and accepts any non-empty password', () => {
    expect(
      signInSchema.parse({ email: ' Prova1@Example.COM ', password: '1' }),
    ).toEqual({ email: 'prova1@example.com', password: '1' })
  })

  it('refuses an invalid email', () => {
    expect(
      firstError(signInSchema.safeParse({ email: 'prova', password: 'x' })),
    ).toBe('Email non valida')
  })
})

describe('changePasswordSchema', () => {
  const valid = {
    currentPassword: 'vecchia',
    newPassword: 'nuova1',
    confirmPassword: 'nuova1',
  }

  it('accepts a valid change (6 characters)', () => {
    expect(changePasswordSchema.safeParse(valid).success).toBe(true)
  })

  it.each([
    [{ currentPassword: '' }, 'Inserisci la password attuale'],
    [
      { newPassword: '12345', confirmPassword: '12345' },
      'La password deve avere almeno 6 caratteri',
    ],
    [
      { newPassword: 'x'.repeat(73), confirmPassword: 'x'.repeat(73) },
      'La password può avere al massimo 72 caratteri',
    ],
    [{ confirmPassword: 'diversa' }, 'Le due password non coincidono'],
    [
      { newPassword: 'vecchia', confirmPassword: 'vecchia' },
      'La nuova password deve essere diversa da quella attuale',
    ],
  ])('refuses %o', (changes, message) => {
    expect(
      firstError(changePasswordSchema.safeParse({ ...valid, ...changes })),
    ).toBe(message)
  })
})

describe('redeemInviteSchema', () => {
  const valid = {
    code: 'abcd efgh-jk23',
    displayName: '  Prova Tre ',
    email: 'Prova3@Example.com',
    password: '123456',
    confirmPassword: '123456',
  }

  it('normalizes code, name and email', () => {
    expect(redeemInviteSchema.parse(valid)).toEqual({
      code: 'ABCDEFGHJK23',
      displayName: 'Prova Tre',
      email: 'prova3@example.com',
      password: '123456',
      confirmPassword: '123456',
    })
  })

  it.each([
    [
      { code: 'ABCD-EFGH-IJK1' },
      'Il codice ha 12 caratteri, per esempio ABCD-EFGH-JKLM',
    ],
    [{ code: 'ABCD' }, 'Il codice ha 12 caratteri, per esempio ABCD-EFGH-JKLM'],
    [{ displayName: '  ' }, 'Inserisci il nome'],
    [
      { password: '12345', confirmPassword: '12345' },
      'La password deve avere almeno 6 caratteri',
    ],
    [{ confirmPassword: '654321' }, 'Le due password non coincidono'],
  ])('refuses %o', (changes, message) => {
    expect(
      firstError(redeemInviteSchema.safeParse({ ...valid, ...changes })),
    ).toBe(message)
  })
})

describe('name schemas', () => {
  it('limit the display name to 50 and the house name to 60 characters', () => {
    expect(displayNameSchema.safeParse('x'.repeat(50)).success).toBe(true)
    expect(displayNameSchema.safeParse('x'.repeat(51)).success).toBe(false)
    expect(householdNameSchema.safeParse('x'.repeat(60)).success).toBe(true)
    expect(householdNameSchema.safeParse('x'.repeat(61)).success).toBe(false)
  })
})
