import { describe, expect, it } from 'vitest'
import { fieldErrors } from './fieldErrors.ts'
import { wasteTypeFormSchema } from './wasteTypeForms.ts'

const form = {
  name: '  Vetro  ',
  icon: '🍾',
  color: '#16a34a',
  instructions: '  Senza tappi  ',
}

describe('wasteTypeFormSchema', () => {
  it('trims the texts; empty instructions are none', () => {
    expect(wasteTypeFormSchema([]).parse(form)).toEqual({
      name: 'Vetro',
      icon: '🍾',
      color: '#16a34a',
      instructions: 'Senza tappi',
    })
    expect(
      wasteTypeFormSchema([]).parse({ ...form, instructions: '   ' })
        .instructions,
    ).toBeNull()
  })

  it('refuses a name already used (case and spaces aside), and bad values', () => {
    const result = wasteTypeFormSchema(['vetro ']).safeParse({
      ...form,
      icon: 'ab',
      color: '#123456',
      instructions: 'x'.repeat(1001),
    })
    expect(result.success).toBe(false)
    if (result.success) return
    expect(fieldErrors(result.error)).toEqual({
      name: 'Esiste già un tipo di rifiuto con questo nome',
      icon: "Scegli un'emoji",
      color: 'Scegli un colore',
      instructions: 'Le istruzioni possono avere al massimo 1000 caratteri',
    })
    expect(
      wasteTypeFormSchema([]).safeParse({ ...form, name: ' ' }).success,
    ).toBe(false)
  })
})
