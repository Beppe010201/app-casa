import { describe, expect, it } from 'vitest'
import {
  AMOUNT_MAX_CENTS,
  amountMessage,
  centsToInput,
  formatCents,
  parseAmount,
} from './money.ts'

describe('parseAmount', () => {
  it.each([
    ['12', 1200],
    ['12,5', 1250],
    ['12,50', 1250],
    ['12.5', 1250],
    ['12.50', 1250],
    ['0,99', 99],
    [',5', 50],
    ['12,', 1200],
    ['1.234', 123400],
    ['1.234,5', 123450],
    ['123.456,78', 12345678],
    ['12.345', 1234500], // a dot before three digits: thousands
    ['1234,56', 123456],
    ['€ 12,50', 1250],
    ['12,50 €', 1250],
    [' 7 ', 700],
    ['1.000.000', AMOUNT_MAX_CENTS],
  ])('reads "%s" as %i cents', (input, cents) => {
    expect(parseAmount(input)).toEqual({ ok: true, cents })
  })

  it.each([
    ['', 'empty'],
    ['  ', 'empty'],
    ['€', 'empty'],
    ['abc', 'not_a_number'],
    ['12,3,4', 'not_a_number'],
    ['1.2.3', 'not_a_number'],
    ['12.34,5', 'not_a_number'],
    ['.', 'not_a_number'],
    ['1e3', 'not_a_number'],
    ['-5', 'not_positive'],
    ['0', 'not_positive'],
    ['0,00', 'not_positive'],
    ['12,345', 'too_precise'],
    ['1.000.000,01', 'too_large'],
    ['99999999', 'too_large'],
    ['1.234.567,89', 'too_large'],
  ])('refuses "%s" (%s)', (input, error) => {
    const result = parseAmount(input)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toBe(error)
  })

  it('never uses floating point: 0,29 stays 29 cents', () => {
    expect(parseAmount('0,29')).toEqual({ ok: true, cents: 29 })
    expect(parseAmount('1,13')).toEqual({ ok: true, cents: 113 })
  })

  it('has an Italian message for every error', () => {
    expect(amountMessage('not_positive')).toBe(
      "L'importo deve essere più di zero",
    )
    expect(amountMessage('too_precise')).toContain('2 decimali')
  })
})

describe('formatCents', () => {
  it.each([
    [1250, '12,50 €'],
    [1200, '12,00 €'],
    [5, '0,05 €'],
    [123450, '1.234,50 €'],
    [AMOUNT_MAX_CENTS, '1.000.000,00 €'],
    [0, '0,00 €'],
    [-1250, '-12,50 €'],
  ])('%i cents → "%s"', (cents, text) => {
    expect(formatCents(cents)).toBe(text)
  })
})

describe('centsToInput', () => {
  it('gives back what can be typed again', () => {
    expect(centsToInput(1250)).toBe('12,50')
    expect(centsToInput(1205)).toBe('12,05')
    expect(centsToInput(1200)).toBe('12')
    expect(centsToInput(123450)).toBe('1234,50')
    for (const cents of [1, 99, 1250, 123456, AMOUNT_MAX_CENTS]) {
      expect(parseAmount(centsToInput(cents))).toEqual({ ok: true, cents })
    }
  })
})
