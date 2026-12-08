import { describe, expect, it } from 'vitest'
import { formatAmount, formatQuantity, parseQuantity } from './quantity.ts'

describe('parseQuantity', () => {
  it.each([
    ['2', 2],
    ['1,5', 1.5],
    ['1.5', 1.5],
    [' 0,250 ', 0.25],
    ['99999', 99999],
    ['0,001', 0.001],
  ])('reads %j as %d', (input, value) => {
    expect(parseQuantity(input)).toEqual({ ok: true, value })
  })

  it('treats an empty field as "no quantity"', () => {
    expect(parseQuantity('')).toEqual({ ok: true, value: null })
    expect(parseQuantity('   ')).toEqual({ ok: true, value: null })
  })

  it.each([
    ['abc', 'not_a_number'],
    ['1,5 kg', 'not_a_number'],
    ['1,2,3', 'not_a_number'],
    ['1e3', 'not_a_number'],
    ['-1', 'not_positive'],
    ['0', 'not_positive'],
    ['0,000', 'not_positive'],
    ['100000', 'too_large'],
    ['1,2345', 'too_precise'],
  ])('refuses %j (%s)', (input, error) => {
    expect(parseQuantity(input)).toEqual({ ok: false, error })
  })
})

describe('formatQuantity and formatAmount', () => {
  it('writes numbers the Italian way', () => {
    expect(formatQuantity(1.5)).toBe('1,5')
    expect(formatQuantity(2)).toBe('2')
    expect(formatQuantity(0.25)).toBe('0,25')
    expect(formatQuantity(null)).toBe('')
  })

  it('joins quantity and unit only when present', () => {
    expect(formatAmount(2, 'kg')).toBe('2 kg')
    expect(formatAmount(3, null)).toBe('3')
    expect(formatAmount(null, 'conf.')).toBe('conf.')
    expect(formatAmount(null, null)).toBe('')
  })
})
