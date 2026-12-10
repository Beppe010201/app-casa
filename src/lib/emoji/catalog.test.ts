import { describe, expect, it } from 'vitest'
import { EMOJI_GROUPS, emojiCatalog } from './catalog.ts'
import { isSingleEmoji } from './emoji.ts'

const group = (id: string) => EMOJI_GROUPS.find((g) => g.id === id)!.entries

describe('emoji catalog', () => {
  it('every emoji of every group is accepted as one emoji by the app and the database', () => {
    for (const { entries } of EMOJI_GROUPS) {
      for (const entry of entries) {
        expect(isSingleEmoji(entry.emoji), entry.name).toBe(true)
      }
    }
  })

  it('about a hundred food and household emoji, about thirty for calendars', () => {
    expect(group('food-home').length).toBeGreaterThanOrEqual(100)
    expect(group('calendar').length).toBeGreaterThanOrEqual(20)
  })

  it('within a group, no emoji and no name twice', () => {
    for (const { entries } of EMOJI_GROUPS) {
      const emoji = entries.map((entry) => entry.emoji)
      const names = entries.map((entry) => entry.name)
      expect(new Set(emoji).size).toBe(emoji.length)
      expect(new Set(names).size).toBe(names.length)
    }
  })

  it.each(['food-home', 'calendar'] as const)(
    'whole catalog with %s first: each emoji and each name once',
    (first) => {
      const all = emojiCatalog(first)
      expect(all[0]).toEqual(group(first)[0])
      expect(new Set(all.map((e) => e.emoji)).size).toBe(all.length)
      expect(new Set(all.map((e) => e.name)).size).toBe(all.length)
    },
  )

  it('an emoji in two groups keeps the words of both', () => {
    const cake = emojiCatalog('calendar').find((e) => e.emoji === '🎂')!
    expect(cake.name).toBe('compleanno')
    expect(cake.keywords).toContain('torta')
    const cakeFood = emojiCatalog('food-home').find((e) => e.emoji === '🎂')!
    expect(cakeFood.name).toBe('torta')
    expect(cakeFood.keywords).toContain('compleanno')
  })

  it('the calendar group has the icons asked for, with Italian words', () => {
    const calendar = emojiCatalog('calendar')
    for (const icon of '📅 🔧 🛠️ 🚗 🎂 🎉 🦷 🏥 💊 👶 🐶 ✈️ 🏠 💡 🔥 🚿 🧾 💶 🎓 ⚽ ♻️ 🗑️'.split(
      ' ',
    )) {
      expect(
        calendar
          .slice(0, group('calendar').length)
          .some((e) => e.emoji === icon),
        icon,
      ).toBe(true)
    }
    const words = (emoji: string) => {
      const entry = calendar.find((e) => e.emoji === emoji)!
      return `${entry.name} ${entry.keywords ?? ''}`
    }
    expect(words('🔧')).toContain('manutenzione')
    expect(words('🚗')).toContain('auto')
    expect(words('🏥')).toContain('medico')
    expect(words('💊')).toContain('farmaci')
    expect(words('🐶')).toContain('animali')
    expect(words('✈️')).toContain('viaggio')
    expect(words('🧾')).toContain('bollette')
    expect(words('🎓')).toContain('scuola')
    expect(words('⚽')).toContain('sport')
    expect(words('♻️')).toContain('rifiuti')
  })

  it('contains the icons of the starting categories and calendar (migrations)', () => {
    const all = emojiCatalog('food-home').map((e) => e.emoji)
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
      '🏠',
    ]) {
      expect(all, icon).toContain(icon)
    }
  })
})
