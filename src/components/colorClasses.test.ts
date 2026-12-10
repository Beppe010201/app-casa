import { describe, expect, it } from 'vitest'
import { PALETTE } from '@/lib/palette.ts'
import { colorBackground } from './colorClasses.ts'

describe('colorBackground', () => {
  it('has a class for every palette color', () => {
    for (const color of PALETTE) {
      expect(colorBackground(color.value)).toBe(`bg-[${color.value}]`)
    }
  })

  it('other colors, or none, are grey', () => {
    expect(colorBackground('#123456')).toBe('bg-slate-400')
    expect(colorBackground(null)).toBe('bg-slate-400')
  })
})
