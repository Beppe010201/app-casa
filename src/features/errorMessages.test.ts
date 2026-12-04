import { describe, expect, it } from 'vitest'
import { DataError } from '@/data/errors.ts'
import { ERROR_MESSAGES, errorMessage } from './errorMessages.ts'

describe('errorMessage', () => {
  it('has a non-empty Italian message for every code', () => {
    for (const message of Object.values(ERROR_MESSAGES)) {
      expect(message.trim().length).toBeGreaterThan(0)
    }
  })

  it('uses the code of a DataError', () => {
    expect(errorMessage(new DataError('wrong_password'))).toBe(
      'La password attuale non è corretta.',
    )
  })

  it('never shows the text of an unexpected error', () => {
    expect(errorMessage(new Error('dettagli interni'))).toBe(
      ERROR_MESSAGES.unknown,
    )
  })
})
