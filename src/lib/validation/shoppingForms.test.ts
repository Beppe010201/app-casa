import { describe, expect, it } from 'vitest'
import { fieldErrors } from './fieldErrors.ts'
import {
  itemFormSchema,
  itemNameSchema,
  listNameSchema,
} from './shoppingForms.ts'

const CAT = '66666666-6666-4666-8666-666666666666'

const form = (over: Record<string, string> = {}) => ({
  name: 'Latte',
  quantity: '',
  unit: '',
  categoryId: '',
  note: '',
  ...over,
})

describe('listNameSchema and itemNameSchema', () => {
  it('trim and require a name within the database limits', () => {
    expect(listNameSchema.parse('  Spesa  ')).toBe('Spesa')
    expect(listNameSchema.safeParse('   ').success).toBe(false)
    expect(listNameSchema.safeParse('x'.repeat(61)).success).toBe(false)
    expect(itemNameSchema.parse(' Pane ')).toBe('Pane')
    expect(itemNameSchema.safeParse('x'.repeat(101)).success).toBe(false)
  })
})

describe('itemFormSchema', () => {
  it('empty fields become null', () => {
    expect(itemFormSchema.parse(form())).toEqual({
      name: 'Latte',
      quantity: null,
      unit: null,
      categoryId: null,
      note: null,
    })
  })

  it('reads quantity with comma, trims unit and note, keeps the category', () => {
    expect(
      itemFormSchema.parse(
        form({ quantity: '1,5', unit: ' kg ', categoryId: CAT, note: ' bio ' }),
      ),
    ).toEqual({
      name: 'Latte',
      quantity: 1.5,
      unit: 'kg',
      categoryId: CAT,
      note: 'bio',
    })
  })

  it('one message per wrong field, in Italian', () => {
    const result = itemFormSchema.safeParse(
      form({
        name: ' ',
        quantity: '0',
        unit: 'x'.repeat(16),
        note: 'x'.repeat(501),
      }),
    )
    expect(result.success).toBe(false)
    expect(fieldErrors(result.error!)).toEqual({
      name: 'Scrivi cosa aggiungere',
      quantity: 'La quantità deve essere maggiore di zero',
      unit: "L'unità può avere al massimo 15 caratteri",
      note: 'La nota può avere al massimo 500 caratteri',
    })
  })

  it('refuses a malformed category', () => {
    expect(itemFormSchema.safeParse(form({ categoryId: 'pane' })).success).toBe(
      false,
    )
  })
})
