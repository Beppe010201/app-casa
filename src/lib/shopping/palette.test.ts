import { describe, expect, it } from 'vitest'
import { PALETTE, colorLabel, isHexColor } from './palette.ts'

/** WCAG contrast ratio between a color and white. */
function contrastWithWhite(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const luminance =
    0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
  return 1.05 / (luminance + 0.05)
}

describe('palette', () => {
  it('has 12 distinct colors, all valid for the database', () => {
    expect(PALETTE).toHaveLength(12)
    expect(new Set(PALETTE.map((c) => c.value)).size).toBe(12)
    expect(new Set(PALETTE.map((c) => c.label)).size).toBe(12)
    for (const color of PALETTE) expect(isHexColor(color.value)).toBe(true)
  })

  it('every color carries white text (contrast at least 3:1, large text and icons)', () => {
    for (const color of PALETTE) {
      expect(
        contrastWithWhite(color.value),
        color.label,
      ).toBeGreaterThanOrEqual(3)
    }
  })

  it('contains the colors of the starting categories (migration)', () => {
    const starting = [
      '#16a34a',
      '#d97706',
      '#dc2626',
      '#0891b2',
      '#ea580c',
      '#2563eb',
      '#4f46e5',
      '#57534e',
      '#9333ea',
      '#0d9488',
    ]
    for (const value of starting) {
      expect(
        PALETTE.some((c) => c.value === value),
        value,
      ).toBe(true)
    }
  })

  it('accepts only lowercase #rrggbb, like the database', () => {
    expect(isHexColor('#0d9488')).toBe(true)
    expect(isHexColor('#0D9488')).toBe(false)
    expect(isHexColor('0d9488')).toBe(false)
    expect(isHexColor('#0d948')).toBe(false)
    expect(isHexColor('#0d9488 ')).toBe(false)
  })

  it('names a color in Italian, or shows the value if outside the palette', () => {
    expect(colorLabel('#2563eb')).toBe('Blu')
    expect(colorLabel('#123456')).toBe('#123456')
  })
})
