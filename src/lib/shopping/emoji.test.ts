import { describe, expect, it } from 'vitest'
import { isSingleEmoji } from './emoji.ts'

describe('isSingleEmoji', () => {
  it.each(['🥦', '🧀', '🧻', '❤️', '👍🏽', '👨‍👩‍👧', '🇮🇹', '1️⃣'])(
    'accepts %s',
    (emoji) => {
      expect(isSingleEmoji(emoji)).toBe(true)
    },
  )

  it.each([
    ['empty', ''],
    ['two emoji', '🥦🥕'],
    ['a letter', 'A'],
    ['a digit', '7'],
    ['a word', 'pane'],
    ['emoji with text', '🥦 verdura'],
    ['leading space', ' 🥦'],
    ['trailing space', '🥦 '],
  ])('refuses %s', (_label, text) => {
    expect(isSingleEmoji(text)).toBe(false)
  })

  it('stays within the database limit (16 characters)', () => {
    expect(isSingleEmoji('👨‍👩‍👧‍👦')).toBe(true)
    expect('👨‍👩‍👧‍👦'.length).toBeLessThanOrEqual(16)
  })
})
