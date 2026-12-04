import { describe, expect, it } from 'vitest'
import { fieldErrors } from './fieldErrors.ts'

describe('fieldErrors', () => {
  it('keeps the first message of each field', () => {
    expect(
      fieldErrors({
        issues: [
          { path: ['password'], message: 'Troppo corta' },
          { path: ['password'], message: 'Seconda' },
          { path: ['email'], message: 'Email non valida' },
          { path: [], message: 'Generale' },
        ],
      }),
    ).toEqual({
      password: 'Troppo corta',
      email: 'Email non valida',
      '': 'Generale',
    })
  })
})
