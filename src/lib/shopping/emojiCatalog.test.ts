import { describe, expect, it } from 'vitest'
import { EMOJI_CATALOG } from './emojiCatalog.ts'
import { isSingleEmoji } from './emoji.ts'

describe('EMOJI_CATALOG', () => {
  it('about a hundred emoji, each accepted as one emoji by the app and the database', () => {
    expect(EMOJI_CATALOG.length).toBeGreaterThanOrEqual(100)
    for (const entry of EMOJI_CATALOG) {
      expect(isSingleEmoji(entry.emoji), entry.name).toBe(true)
    }
  })

  it('no emoji and no name twice', () => {
    const emoji = EMOJI_CATALOG.map((entry) => entry.emoji)
    const names = EMOJI_CATALOG.map((entry) => entry.name)
    expect(new Set(emoji).size).toBe(emoji.length)
    expect(new Set(names).size).toBe(names.length)
  })

  it('contains the icons of the starting categories (migration)', () => {
    for (const icon of [
      '🥦',
      '🥖',
      '🥩',
      '🐟',
      '🧀',
      '🥛',
      '🧊',
      '🥫',
      '🧃',
      '🧻',
    ]) {
      expect(
        EMOJI_CATALOG.some((entry) => entry.emoji === icon),
        icon,
      ).toBe(true)
    }
  })
})
