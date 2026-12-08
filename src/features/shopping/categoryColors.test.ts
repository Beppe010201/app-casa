import { describe, expect, it } from 'vitest'
import { PALETTE } from '@/lib/shopping/palette.ts'
import { categoryBackground } from './categoryColors.ts'

describe('categoryBackground', () => {
  it('has a class for every palette color', () => {
    for (const color of PALETTE) {
      expect(categoryBackground(color.value)).toBe(`bg-[${color.value}]`)
    }
  })

  it('other colors, or none, are grey', () => {
    expect(categoryBackground('#123456')).toBe('bg-slate-400')
    expect(categoryBackground(null)).toBe('bg-slate-400')
  })
})
